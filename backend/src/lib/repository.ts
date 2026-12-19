import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AlertRecord,
  EnvironmentalReading,
  MonitoringLocation,
  ThresholdConfig,
} from '../types/domain';
import { DEFAULT_THRESHOLDS } from './aqi';

export interface EcoTrackRepository {
  getLocations(): Promise<MonitoringLocation[]>;
  getLocationById(locationId: string): Promise<MonitoringLocation | null>;
  saveLocation(location: MonitoringLocation): Promise<MonitoringLocation>;
  updateLocation(
    locationId: string,
    updates: Partial<Omit<MonitoringLocation, 'locationId' | 'createdAt'>>
  ): Promise<MonitoringLocation | null>;
  saveReading(reading: EnvironmentalReading): Promise<void>;
  getLatestReadings(limit?: number, locationId?: string): Promise<EnvironmentalReading[]>;
  getReadingsHistory(params: {
    locationId?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<EnvironmentalReading[]>;
  saveAlert(alert: AlertRecord): Promise<void>;
  getAlerts(params?: { limit?: number; severity?: string; locationId?: string }): Promise<AlertRecord[]>;
  getThresholds(): Promise<ThresholdConfig>;
  saveThresholds(config: ThresholdConfig): Promise<ThresholdConfig>;
}

/**
 * Single-Table Amazon DynamoDB Repository (Zero Scan operations).
 *
 * Key Schema:
 * - Location:   PK = LOCATION#<id>, SK = METADATA | GSI1PK = LOCATIONS, GSI1SK = LOCATION#<id>
 * - Reading:    PK = LOCATION#<id>, SK = READING#<iso> | GSI1PK = READINGS, GSI1SK = <iso>#<id>
 * - Alert:      PK = ALERT#<id>,    SK = METADATA | GSI1PK = ALERTS, GSI1SK = <iso>#<id>
 * - Thresholds: PK = CONFIG#THRESHOLDS, SK = CURRENT
 */
export class DynamoRepository implements EcoTrackRepository {
  private readonly docClient: DynamoDBDocumentClient;
  private readonly ssmClient: SSMClient;
  private readonly tableName: string;

  constructor(tableName?: string) {
    const region = process.env.AWS_REGION || 'ap-south-1';
    const ddb = new DynamoDBClient({ region });
    this.docClient = DynamoDBDocumentClient.from(ddb, {
      marshallOptions: { removeUndefinedValues: true },
    });
    this.ssmClient = new SSMClient({ region });
    this.tableName = tableName || process.env.TABLE_NAME || 'EcoTrack-prod';
  }

  async getLocations(): Promise<MonitoringLocation[]> {
    const res = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: { ':pk': 'LOCATIONS' },
      })
    );
    return (res.Items || []).map((item) => stripKeys<MonitoringLocation>(item));
  }

  async getLocationById(locationId: string): Promise<MonitoringLocation | null> {
    const res = await this.docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { PK: `LOCATION#${locationId}`, SK: 'METADATA' },
      })
    );
    return res.Item ? stripKeys<MonitoringLocation>(res.Item) : null;
  }

  async saveLocation(location: MonitoringLocation): Promise<MonitoringLocation> {
    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: `LOCATION#${location.locationId}`,
          SK: 'METADATA',
          GSI1PK: 'LOCATIONS',
          GSI1SK: `LOCATION#${location.locationId}`,
          entityType: 'LOCATION',
          ...location,
        },
      })
    );
    return location;
  }

  async updateLocation(
    locationId: string,
    updates: Partial<Omit<MonitoringLocation, 'locationId' | 'createdAt'>>
  ): Promise<MonitoringLocation | null> {
    const existing = await this.getLocationById(locationId);
    if (!existing) return null;

    const merged: MonitoringLocation = {
      ...existing,
      ...updates,
      locationId,
      updatedAt: updates.updatedAt || new Date().toISOString(),
    };

    await this.saveLocation(merged);
    return merged;
  }

  async saveReading(reading: EnvironmentalReading): Promise<void> {
    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: `LOCATION#${reading.locationId}`,
          SK: `READING#${reading.timestamp}`,
          GSI1PK: 'READINGS',
          GSI1SK: `${reading.timestamp}#${reading.locationId}`,
          entityType: 'READING',
          ...reading,
        },
      })
    );

    // Denormalize latestReading onto location metadata if newer (or missing)
    const existingLocation = await this.getLocationById(reading.locationId);
    if (existingLocation) {
      const currentTs = existingLocation.latestReading?.timestamp;
      if (!currentTs || reading.timestamp >= currentTs) {
        await this.docClient.send(
          new UpdateCommand({
            TableName: this.tableName,
            Key: { PK: `LOCATION#${reading.locationId}`, SK: 'METADATA' },
            UpdateExpression: 'SET latestReading = :lr, updatedAt = :ua',
            ExpressionAttributeValues: {
              ':lr': reading,
              ':ua': new Date().toISOString(),
            },
          })
        );
      }
    }
  }

  async getLatestReadings(limit = 50, locationId?: string): Promise<EnvironmentalReading[]> {
    if (locationId) {
      const res = await this.docClient.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          ExpressionAttributeValues: {
            ':pk': `LOCATION#${locationId}`,
            ':prefix': 'READING#',
          },
          ScanIndexForward: false,
          Limit: limit,
        })
      );
      return (res.Items || []).map((item) => stripKeys<EnvironmentalReading>(item));
    }

    const res = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: { ':pk': 'READINGS' },
        ScanIndexForward: false,
        Limit: limit,
      })
    );
    return (res.Items || []).map((item) => stripKeys<EnvironmentalReading>(item));
  }

  async getReadingsHistory(params: {
    locationId?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<EnvironmentalReading[]> {
    const fromIso = params.from || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const toIso = params.to || new Date().toISOString();
    const limit = params.limit || 500;

    if (params.locationId) {
      const res = await this.docClient.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'PK = :pk AND SK BETWEEN :from AND :to',
          ExpressionAttributeValues: {
            ':pk': `LOCATION#${params.locationId}`,
            ':from': `READING#${fromIso}`,
            ':to': `READING#${toIso}\uffff`,
          },
          ScanIndexForward: true,
          Limit: limit,
        })
      );
      return (res.Items || []).map((item) => stripKeys<EnvironmentalReading>(item));
    }

    const res = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk AND GSI1SK BETWEEN :from AND :to',
        ExpressionAttributeValues: {
          ':pk': 'READINGS',
          ':from': fromIso,
          ':to': `${toIso}\uffff`,
        },
        ScanIndexForward: true,
        Limit: limit,
      })
    );
    return (res.Items || []).map((item) => stripKeys<EnvironmentalReading>(item));
  }

  async saveAlert(alert: AlertRecord): Promise<void> {
    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: `ALERT#${alert.alertId}`,
          SK: 'METADATA',
          GSI1PK: 'ALERTS',
          GSI1SK: `${alert.timestamp}#${alert.alertId}`,
          entityType: 'ALERT',
          ...alert,
        },
      })
    );
  }

  async getAlerts(params?: {
    limit?: number;
    severity?: string;
    locationId?: string;
  }): Promise<AlertRecord[]> {
    const limit = params?.limit || 100;
    const res = await this.docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: { ':pk': 'ALERTS' },
        ScanIndexForward: false,
        Limit: limit,
      })
    );

    let items = (res.Items || []).map((item) => stripKeys<AlertRecord>(item));
    if (params?.severity) {
      items = items.filter((a) => a.severity === params.severity);
    }
    if (params?.locationId) {
      items = items.filter((a) => a.locationId === params.locationId);
    }
    return items;
  }

  async getThresholds(): Promise<ThresholdConfig> {
    const res = await this.docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { PK: 'CONFIG#THRESHOLDS', SK: 'CURRENT' },
      })
    );
    if (res.Item) {
      return stripKeys<ThresholdConfig>(res.Item);
    }

    // Fallback to SSM Parameter Store if configured
    const paramName = process.env.THRESHOLDS_PARAM_NAME?.trim();
    if (paramName) {
      try {
        const ssmRes = await this.ssmClient.send(new GetParameterCommand({ Name: paramName }));
        if (ssmRes.Parameter?.Value) {
          const parsed = JSON.parse(ssmRes.Parameter.Value);
          return {
            ...DEFAULT_THRESHOLDS,
            ...parsed,
            updatedAt: new Date().toISOString(),
            updatedBy: 'ssm-parameter-default',
          };
        }
      } catch (err) {
        console.warn('SSM fallback failed, using built-in defaults:', err);
      }
    }

    return {
      ...DEFAULT_THRESHOLDS,
      updatedAt: new Date().toISOString(),
      updatedBy: 'system-default',
    };
  }

  async saveThresholds(config: ThresholdConfig): Promise<ThresholdConfig> {
    await this.docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: 'CONFIG#THRESHOLDS',
          SK: 'CURRENT',
          entityType: 'CONFIG',
          ...config,
        },
      })
    );
    return config;
  }
}

function stripKeys<T>(item: Record<string, unknown>): T {
  const { PK, SK, GSI1PK, GSI1SK, entityType, ...rest } = item;
  void PK;
  void SK;
  void GSI1PK;
  void GSI1SK;
  void entityType;
  return rest as unknown as T;
}

interface LocalDbShape {
  locations: Record<string, MonitoringLocation>;
  readings: EnvironmentalReading[];
  alerts: AlertRecord[];
  thresholds: ThresholdConfig;
}

/**
 * Local JSON-file-backed repository used exclusively for local development and tests.
 */
export class LocalFileRepository implements EcoTrackRepository {
  private readonly filePath: string;

  constructor(filePath?: string) {
    this.filePath =
      filePath ||
      process.env.LOCAL_DB_PATH ||
      path.resolve(process.cwd(), '.local-db.json');
  }

  private readDb(): LocalDbShape {
    if (!fs.existsSync(this.filePath)) {
      const initial: LocalDbShape = {
        locations: {},
        readings: [],
        alerts: [],
        thresholds: {
          ...DEFAULT_THRESHOLDS,
          updatedAt: new Date().toISOString(),
          updatedBy: 'system-default',
        },
      };
      this.writeDb(initial);
      return initial;
    }
    const raw = fs.readFileSync(this.filePath, 'utf-8');
    return JSON.parse(raw) as LocalDbShape;
  }

  private writeDb(db: LocalDbShape): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.filePath, JSON.stringify(db, null, 2), 'utf-8');
  }

  async getLocations(): Promise<MonitoringLocation[]> {
    const db = this.readDb();
    return Object.values(db.locations).sort((a, b) => a.locationId.localeCompare(b.locationId));
  }

  async getLocationById(locationId: string): Promise<MonitoringLocation | null> {
    const db = this.readDb();
    return db.locations[locationId] || null;
  }

  async saveLocation(location: MonitoringLocation): Promise<MonitoringLocation> {
    const db = this.readDb();
    db.locations[location.locationId] = location;
    this.writeDb(db);
    return location;
  }

  async updateLocation(
    locationId: string,
    updates: Partial<Omit<MonitoringLocation, 'locationId' | 'createdAt'>>
  ): Promise<MonitoringLocation | null> {
    const db = this.readDb();
    const existing = db.locations[locationId];
    if (!existing) return null;
    const merged: MonitoringLocation = {
      ...existing,
      ...updates,
      locationId,
      updatedAt: updates.updatedAt || new Date().toISOString(),
    };
    db.locations[locationId] = merged;
    this.writeDb(db);
    return merged;
  }

  async saveReading(reading: EnvironmentalReading): Promise<void> {
    const db = this.readDb();
    db.readings.push(reading);
    // Keep readings sorted descending or ascending, cap local JSON size reasonably at 5000
    if (db.readings.length > 5000) {
      db.readings = db.readings.slice(-5000);
    }
    const loc = db.locations[reading.locationId];
    if (loc) {
      if (!loc.latestReading || reading.timestamp >= loc.latestReading.timestamp) {
        loc.latestReading = reading;
        loc.updatedAt = new Date().toISOString();
      }
    }
    this.writeDb(db);
  }

  async getLatestReadings(limit = 50, locationId?: string): Promise<EnvironmentalReading[]> {
    const db = this.readDb();
    let list = [...db.readings];
    if (locationId) {
      list = list.filter((r) => r.locationId === locationId);
    }
    return list
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, limit);
  }

  async getReadingsHistory(params: {
    locationId?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<EnvironmentalReading[]> {
    const db = this.readDb();
    const fromIso = params.from || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const toIso = params.to || new Date().toISOString();
    const limit = params.limit || 500;

    let list = db.readings.filter((r) => r.timestamp >= fromIso && r.timestamp <= toIso);
    if (params.locationId) {
      list = list.filter((r) => r.locationId === params.locationId);
    }
    return list
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      .slice(0, limit);
  }

  async saveAlert(alert: AlertRecord): Promise<void> {
    const db = this.readDb();
    db.alerts.unshift(alert);
    if (db.alerts.length > 500) {
      db.alerts = db.alerts.slice(0, 500);
    }
    this.writeDb(db);
  }

  async getAlerts(params?: {
    limit?: number;
    severity?: string;
    locationId?: string;
  }): Promise<AlertRecord[]> {
    const db = this.readDb();
    let items = [...db.alerts].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    if (params?.severity) {
      items = items.filter((a) => a.severity === params.severity);
    }
    if (params?.locationId) {
      items = items.filter((a) => a.locationId === params.locationId);
    }
    return items.slice(0, params?.limit || 100);
  }

  async getThresholds(): Promise<ThresholdConfig> {
    return this.readDb().thresholds;
  }

  async saveThresholds(config: ThresholdConfig): Promise<ThresholdConfig> {
    const db = this.readDb();
    db.thresholds = config;
    this.writeDb(db);
    return config;
  }
}

let singletonRepo: EcoTrackRepository | null = null;

export function getRepository(): EcoTrackRepository {
  if (!singletonRepo) {
    if (process.env.IS_LOCAL_DEV === 'true' && process.env.USE_AWS_DYNAMODB !== 'true') {
      singletonRepo = new LocalFileRepository();
    } else {
      singletonRepo = new DynamoRepository();
    }
  }
  return singletonRepo;
}

export function setRepositoryForTesting(repo: EcoTrackRepository | null): void {
  singletonRepo = repo;
}
