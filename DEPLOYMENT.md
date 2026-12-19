# EcoTrack AWS Deployment Guide (Under 30 Minutes)

This guide covers deploying **EcoTrack** to AWS using **AWS SAM** (recommended, ~10 minutes) as well as **manual AWS Console / CLI** setup.

---

## Option A: Automated Deployment via AWS SAM (Recommended)

### Prerequisites
- AWS Account with permissions for CloudFormation, IAM, Lambda, API Gateway, DynamoDB, SNS, S3, CloudFront, Cognito, and SSM
- [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) configured (`aws configure`)
- [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html)
- Node.js 20+

### Step 1: Install & Build Backend
```bash
npm run install:all
npm run build:backend
```

### Step 2: Build & Deploy Infrastructure via SAM
```bash
sam build --template-file infra/template.yaml
sam deploy --guided --capabilities CAPABILITY_IAM
```
Recommended prompts:
- **Stack Name**: `ecotrack-prod`
- **AWS Region**: `ap-south-1` (or your preferred region)
- **Parameter `Environment`**: `prod`
- **Parameter `AlertNotificationEmail`**: `your-email@example.com` *(confirm the AWS SNS subscription email that arrives in your inbox!)*
- **Confirm changes before deploy**: `y`
- **Allow SAM CLI IAM role creation**: `y`

Note the CloudFormation **Outputs** after deploy completes:
- `ApiEndpoint`
- `CloudFrontUrl`
- `FrontendBucketName`
- `CloudFrontDistributionId`
- `DynamoDBTableName`
- `SNSTopicArn`
- `CognitoUserPoolId`
- `CognitoUserPoolClientId`

### Step 3: Create an Admin User in Amazon Cognito
```bash
aws cognito-idp admin-create-user \
  --user-pool-id <CognitoUserPoolId> \
  --username admin@ecotrack.city \
  --user-attributes Name=email,Value=admin@ecotrack.city Name=email_verified,Value=true \
  --message-action SUPPRESS

aws cognito-idp admin-set-user-password \
  --user-pool-id <CognitoUserPoolId> \
  --username admin@ecotrack.city \
  --password "EcoTrack#2026Admin" \
  --permanent
```

### Step 4: Seed Simulated Bengaluru Data into DynamoDB
```bash
# Linux / macOS
AWS_REGION=ap-south-1 TABLE_NAME=<DynamoDBTableName> npm run seed:aws

# Windows PowerShell
$env:AWS_REGION="ap-south-1"; $env:TABLE_NAME="<DynamoDBTableName>"; npm run seed:aws
```
This populates 7 Bengaluru locations, 392 `SIMULATED` readings (7 days), and historical simulated alert events.

### Step 5: Configure & Build the React Frontend
Create `frontend/.env.production.local`:
```env
VITE_API_BASE_URL=<ApiEndpoint>
VITE_AWS_REGION=ap-south-1
VITE_COGNITO_CLIENT_ID=<CognitoUserPoolClientId>
VITE_USE_LOCAL_AUTH=false
```

Build the production frontend bundle:
```bash
npm run build:frontend
```

### Step 6: Upload to Private S3 & Invalidate CloudFront
```bash
aws s3 sync frontend/dist s3://<FrontendBucketName> --delete
aws cloudfront create-invalidation \
  --distribution-id <CloudFrontDistributionId> \
  --paths "/*"
```

Open `<CloudFrontUrl>` in your browser! Your HTTPS SPA is now live behind CloudFront + OAC with a completely private S3 origin.

---

## Option B: Manual AWS Console Setup Summary

If deploying manually without SAM:
1. **DynamoDB**: Create table `EcoTrack-prod` (`PK` String HASH, `SK` String RANGE), On-Demand capacity, add `GSI1` (`GSI1PK` HASH, `GSI1SK` RANGE, Project ALL), enable PITR.
2. **SNS**: Create standard topic `ecotrack-alerts-prod`, add an Email subscription and confirm it.
3. **Cognito**: Create User Pool (`AllowAdminCreateUserOnly`, email sign-in), create App Client without secret (`ALLOW_USER_PASSWORD_AUTH`).
4. **Lambda**: Create 6 Node.js 20 functions from `backend/dist/handlers/*.js`, attach least-privilege IAM policies, and configure `TABLE_NAME`, `SNS_TOPIC_ARN`, `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, and `ALLOWED_ORIGIN`.
5. **API Gateway**: Create REST API with `/dashboard`, `/readings`, `/readings/history`, `/alerts`, `/alerts/test`, `/locations`, `/locations/{id}`, and `/thresholds` proxy integrations, enable CORS, and deploy to `prod`.
6. **S3 + CloudFront OAC**: Create a private S3 bucket (Block All Public Access = ON), create a CloudFront distribution with Origin Access Control (OAC), apply the S3 bucket policy granting `s3:GetObject` only to `cloudfront.amazonaws.com` for that distribution ARN, and add 403/404 -> `/index.html` (200) custom error responses.

---

## Teardown / Cleanup

To avoid ongoing charges after judging:
```bash
aws s3 rm s3://<FrontendBucketName> --recursive
sam delete --stack-name ecotrack-prod
```
*(Note: `EcoTrackTable` has `DeletionPolicy: Retain` for safety; delete it manually in the DynamoDB console if no longer needed.)*
