#!/usr/bin/env bash
# Read-only AWS inspection for the existing CampusFlow resources.
# Requires the campusflow AWS profile and the CampusFlowInspectReadOnly policy.
# Never creates, modifies or deletes anything.
set -u
export AWS_PROFILE="${AWS_PROFILE:-campusflow}"
ACC=$(aws sts get-caller-identity --query Account --output text 2>/dev/null)
POOL="ap-southeast-2_zw9E6Z13B"
TABLE="CampusFlow-dev"
BUCKET="campusflow-dev-documents-muskan"
FAIL=0
section() { printf '\n== %s\n' "$1"; }
run() { # label, command...
  local label=$1; shift
  if out=$("$@" 2>&1); then
    printf '  OK   %s\n' "$label"
    printf '%s\n' "$out" | sed 's/^/       /' | head -c 4000
    printf '\n'
  else
    FAIL=$((FAIL+1))
    printf '  DENY %s\n       %s\n' "$label" "$(printf '%s' "$out" | head -3)"
  fi
}

[ -n "$ACC" ] && printf 'Account: %s\n' "$ACC" || { echo "No AWS credentials (AWS_PROFILE=$AWS_PROFILE)"; exit 1; }

section "Cognito User Pool ($POOL, ap-southeast-2)"
run "describe-user-pool" aws cognito-idp describe-user-pool --user-pool-id "$POOL" --region ap-southeast-2 \
  --query 'UserPool.{Name:Name,Status:Status,UsernameAttributes:UsernameAttributes,MfaConfiguration:MfaConfiguration,AutoVerifiedAttributes:AutoVerifiedAttributes,SignInPolicy:SignInPolicy,EmailConfiguration:EmailConfiguration,EstimatedNumberOfUsers:EstimatedNumberOfUsers}'
run "list-user-pool-clients" aws cognito-idp list-user-pool-clients --user-pool-id "$POOL" --region ap-southeast-2 \
  --query 'UserPoolClients[].{ClientId:ClientId,ClientName:ClientName}'
for C in 4b8civ9f1e403i2ntprfq73r5v 1ojrtiqjd91e4ge4iv6mj8vf8d; do
  run "describe-client $C" aws cognito-idp describe-user-pool-client --user-pool-id "$POOL" --client-id "$C" --region ap-southeast-2 \
    --query 'UserPoolClient.{Name:ClientName,ExplicitAuthFlows:ExplicitAuthFlows,CallbackURLs:CallbackURLs,LogoutURLs:LogoutURLs,TokenValidity:TokenValidityUnits,GenerateSecret:GenerateSecret}'
done
run "list-groups" aws cognito-idp list-groups --user-pool-id "$POOL" --region ap-southeast-2 --query 'Groups[].{Name:GroupName,Precedence:Precedence}'

section "DynamoDB table ($TABLE, ap-southeast-2)"
run "describe-table" aws dynamodb describe-table --table-name "$TABLE" --region ap-southeast-2 \
  --query 'Table.{Status:TableStatus,Billing:BillingModeSummary.BillingMode,Keys:KeySchema,GSIs:GlobalSecondaryIndexes[].{Name:IndexName,Status:IndexStatus,Keys:KeySchema},Stream:StreamSpecification,DeletionProtection:DeletionProtectionEnabled,SSE:S.SSEDescription,ItemCount:ItemCount}'
run "describe-ttl" aws dynamodb describe-time-to-live --table-name "$TABLE" --region ap-southeast-2 \
  --query 'TimeToLiveDescription'
run "describe-backups" aws dynamodb describe-continuous-backups --table-name "$TABLE" --region ap-southeast-2 \
  --query 'ContinuousBackupsDescription.ContinuousBackupsStatus'

section "S3 bucket ($BUCKET, ap-southeast-2)"
run "head-bucket" aws s3api head-bucket --bucket "$BUCKET" --region ap-southeast-2
run "public-access-block" aws s3api get-public-access-block --bucket "$BUCKET" --region ap-southeast-2 --query 'PublicAccessBlockConfiguration'
if out=$(aws s3api get-bucket-policy-status --bucket "$BUCKET" --region ap-southeast-2 --query 'PolicyStatus' 2>&1); then
  printf '  OK   bucket-policy-status\n       %s\n' "$out"
elif printf '%s' "$out" | grep -q NoSuchBucketPolicy; then
  printf '  OK   bucket-policy-status\n       no bucket policy (private by default)\n'
else
  FAIL=$((FAIL+1)); printf '  DENY bucket-policy-status\n       %s\n' "$out"
fi
run "bucket-cors" aws s3api get-bucket-cors --bucket "$BUCKET" --region ap-southeast-2 --query 'CORSRules'
run "bucket-versioning" aws s3api get-bucket-versioning --bucket "$BUCKET" --region ap-southeast-2
run "bucket-encryption" aws s3api get-bucket-encryption --bucket "$BUCKET" --region ap-southeast-2 --query 'ServerSideEncryptionConfiguration'
run "bucket-location" aws s3api get-bucket-location --bucket "$BUCKET" --region ap-southeast-2 --query 'LocationConstraint'

printf '\n================================\n'
if [ "$FAIL" -eq 0 ]; then
  echo "All inspections succeeded."
else
  echo "$FAIL inspection(s) denied - attach infra/iam/inspect-readonly.json (see infra/iam/README.md)."
fi
