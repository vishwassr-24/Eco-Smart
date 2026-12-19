import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import { randomUUID } from 'node:crypto';
import type { AlertRecord, EnvironmentalReading, ThresholdConfig } from '../types/domain';

let snsClient: SNSClient | null = null;

function getSnsClient(): SNSClient {
  if (!snsClient) {
    snsClient = new SNSClient({ region: process.env.AWS_REGION || 'ap-south-1' });
  }
  return snsClient;
}

export interface ThresholdViolation {
  metric: AlertRecord['metric'];
  value: number;
  threshold: number;
  severity: 'WARNING' | 'CRITICAL';
  message: string;
}

/**
 * Evaluates a reading against configured environmental thresholds.
 */
export function evaluateReadingThresholds(
  reading: EnvironmentalReading,
  thresholds: ThresholdConfig,
  locationName?: string
): ThresholdViolation[] {
  const label = locationName ? `${locationName} (${reading.locationId})` : reading.locationId;
  const sourceTag = reading.source === 'SIMULATED' ? ' [SIMULATED]' : '';
  const violations: ThresholdViolation[] = [];

  if (reading.aqi >= thresholds.aqiCritical) {
    violations.push({
      metric: 'aqi',
      value: reading.aqi,
      threshold: thresholds.aqiCritical,
      severity: 'CRITICAL',
      message: `CRITICAL AQI${sourceTag} at ${label}: AQI reached ${reading.aqi} (critical threshold: ${thresholds.aqiCritical})`,
    });
  } else if (reading.aqi >= thresholds.aqiWarning) {
    violations.push({
      metric: 'aqi',
      value: reading.aqi,
      threshold: thresholds.aqiWarning,
      severity: 'WARNING',
      message: `Elevated AQI${sourceTag} at ${label}: AQI reached ${reading.aqi} (warning threshold: ${thresholds.aqiWarning})`,
    });
  }

  if (reading.temperature >= thresholds.tempMax) {
    violations.push({
      metric: 'temperature',
      value: reading.temperature,
      threshold: thresholds.tempMax,
      severity: 'WARNING',
      message: `High temperature${sourceTag} at ${label}: ${reading.temperature}°C (max threshold: ${thresholds.tempMax}°C)`,
    });
  } else if (reading.temperature <= thresholds.tempMin) {
    violations.push({
      metric: 'temperature',
      value: reading.temperature,
      threshold: thresholds.tempMin,
      severity: 'WARNING',
      message: `Low temperature${sourceTag} at ${label}: ${reading.temperature}°C (min threshold: ${thresholds.tempMin}°C)`,
    });
  }

  if (reading.humidity >= thresholds.humidityMax) {
    violations.push({
      metric: 'humidity',
      value: reading.humidity,
      threshold: thresholds.humidityMax,
      severity: 'WARNING',
      message: `High humidity${sourceTag} at ${label}: ${reading.humidity}% (max threshold: ${thresholds.humidityMax}%)`,
    });
  } else if (reading.humidity <= thresholds.humidityMin) {
    violations.push({
      metric: 'humidity',
      value: reading.humidity,
      threshold: thresholds.humidityMin,
      severity: 'WARNING',
      message: `Low humidity${sourceTag} at ${label}: ${reading.humidity}% (min threshold: ${thresholds.humidityMin}%)`,
    });
  }

  if (reading.noise >= thresholds.noiseMax) {
    violations.push({
      metric: 'noise',
      value: reading.noise,
      threshold: thresholds.noiseMax,
      severity: 'WARNING',
      message: `High noise level${sourceTag} at ${label}: ${reading.noise} dB (max threshold: ${thresholds.noiseMax} dB)`,
    });
  }

  return violations;
}

/**
 * Publishes an alert message to Amazon SNS (or logs local dev dispatch if SNS_TOPIC_ARN is unset locally).
 */
export async function dispatchSnsAlert(params: {
  subject: string;
  alert: Omit<AlertRecord, 'alertId' | 'snsPublished' | 'snsMessageId' | 'snsError'>;
}): Promise<AlertRecord> {
  const alertId = randomUUID();
  const topicArn = process.env.SNS_TOPIC_ARN?.trim();

  if (!topicArn) {
    const isLocal = process.env.IS_LOCAL_DEV === 'true';
    const localMessageId = isLocal ? `local-sns-${alertId.slice(0, 8)}` : undefined;
    return {
      ...params.alert,
      alertId,
      snsPublished: isLocal,
      snsMessageId: localMessageId,
      snsError: isLocal ? undefined : 'SNS_TOPIC_ARN is not configured',
    };
  }

  try {
    const response = await getSnsClient().send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: params.subject.slice(0, 100),
        Message: JSON.stringify(
          {
            system: 'EcoTrack Smart City Environment Monitoring',
            alertId,
            severity: params.alert.severity,
            locationId: params.alert.locationId,
            locationName: params.alert.locationName,
            metric: params.alert.metric,
            value: params.alert.value,
            threshold: params.alert.threshold,
            source: params.alert.source,
            message: params.alert.message,
            timestamp: params.alert.timestamp,
          },
          null,
          2
        ),
        MessageAttributes: {
          severity: {
            DataType: 'String',
            StringValue: params.alert.severity,
          },
          source: {
            DataType: 'String',
            StringValue: params.alert.source,
          },
        },
      })
    );

    return {
      ...params.alert,
      alertId,
      snsPublished: true,
      snsMessageId: response.MessageId,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'SNS publish failed';
    console.error('SNS publish error:', errMsg);
    return {
      ...params.alert,
      alertId,
      snsPublished: false,
      snsError: errMsg,
    };
  }
}
