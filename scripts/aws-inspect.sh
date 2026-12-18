#!/usr/bin/env bash
# Read-only AWS inspection for the stack-managed CampusFlow resources.
# Resource IDs are read from CloudFormation stack outputs - no hardcoded manual
# IDs. Requires the campusflow AWS profile and the CampusFlowInspectReadOnly
# policy (which includes cloudformation:DescribeStacks for output lookup).
# Never creates, modifies or deletes anything.
set -u
export AWS_PROFILE="${AWS_PROFILE:-campusflow}"
STACK="${STACK:-campusflow-dev}"
REGION="${AWS_REGION:-ap-southeast-2}"
ACC=$(aws sts get-caller-identity --query Account --output text 2>/dev/null)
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
stack_output() { # output key
  aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text 2>/dev/null
}

[ -n "$ACC" ] && printf 'Account: %s\n' "$ACC" || { echo "No AWS credentials (AWS_PROFILE=$AWS_PROFILE)"; exit 1; }

POOL=$(stack_output CognitoUserPoolId)
WEB_CLIENT=$(stack_output CognitoWebClientId)
MOBILE_CLIENT=$(stack_output CognitoMobileClientId)
TABLE=$(stack_output CampusFlowTableName)
BUCKET=$(stack_output DocumentsBucketName)
SES_FROM=$(stack_output SesFromEmail)

if [ -z "$POOL" ] || [ -z "$WEB_CLIENT" ] || [ -z "$MOBILE_CLIENT" ] || [ -z "$TABLE" ] || [ -z "$BUCKET" ]; then
  echo "Missing resource outputs on stack '$STACK' ($REGION). Deploy it first or set STACK=<name>."
  exit 1
fi

section "Stack outputs ($STACK, $REGION)"
printf '  User Pool:    %s\n  Web client:   %s\n  Mobile client:%s\n  Table:        %s\n  Bucket:       %s\n  SES From:     %s\n' \
  "$POOL" "$WEB_CLIENT" "$MOBILE_CLIENT" "$TABLE" "$BUCKET" "${SES_FROM:-(none)}"

section "Cognito User Pool ($POOL, $REGION)"
run "describe-user-pool" aws cognito-idp describe-user-pool --user-pool-id "$POOL" --region "$REGION" \
  --query 'UserPool.{Name:Name,Status:Status,UsernameAttributes:UsernameAttributes,MfaConfiguration:MfaConfiguration,AutoVerifiedAttributes:AutoVerifiedAttributes,SignInPolicy:SignInPolicy,EmailConfiguration:EmailConfiguration,EstimatedNumberOfUsers:EstimatedNumberOfUsers}'
run "list-user-pool-clients" aws cognito-idp list-user-pool-clients --user-pool-id "$POOL" --region "$REGION" \
  --query 'UserPoolClients[].{ClientId:ClientId,ClientName:ClientName}'
for C in "$WEB_CLIENT" "$MOBILE_CLIENT"; do
  run "describe-client $C" aws cognito-idp describe-user-pool-client --user-pool-id "$POOL" --client-id "$C" --region "$REGION" \
    --query 'UserPoolClient.{Name:ClientName,ExplicitAuthFlows:ExplicitAuthFlows,CallbackURLs:CallbackURLs,LogoutURLs:LogoutURLs,TokenValidity:TokenValidityUnits,GenerateSecret:GenerateSecret}'
done
run "list-groups" aws cognito-idp list-groups --user-pool-id "$POOL" --region "$REGION" --query 'Groups[].{Name:GroupName,Precedence:Precedence}'

section "DynamoDB table ($TABLE, $REGION)"
run "describe-table" aws dynamodb describe-table --table-name "$TABLE" --region "$REGION" \
  --query 'Table.{Status:TableStatus,Billing:BillingModeSummary.BillingMode,Keys:KeySchema,GSIs:GlobalSecondaryIndexes[].{Name:IndexName,Status:IndexStatus,Keys:KeySchema},Stream:StreamSpecification,DeletionProtection:DeletionProtectionEnabled,SSE:S.SSEDescription,ItemCount:ItemCount}'
run "describe-ttl" aws dynamodb describe-time-to-live --table-name "$TABLE" --region "$REGION" \
  --query 'TimeToLiveDescription'
run "describe-backups" aws dynamodb describe-continuous-backups --table-name "$TABLE" --region "$REGION" \
  --query 'ContinuousBackupsDescription.ContinuousBackupsStatus'

section "S3 bucket ($BUCKET, $REGION)"
run "head-bucket" aws s3api head-bucket --bucket "$BUCKET" --region "$REGION"
run "public-access-block" aws s3api get-public-access-block --bucket "$BUCKET" --region "$REGION" --query 'PublicAccessBlockConfiguration'
if out=$(aws s3api get-bucket-policy-status --bucket "$BUCKET" --region "$REGION" --query 'PolicyStatus' 2>&1); then
  printf '  OK   bucket-policy-status\n       %s\n' "$out"
elif printf '%s' "$out" | grep -q NoSuchBucketPolicy; then
  printf '  OK   bucket-policy-status\n       no bucket policy (private by default)\n'
else
  FAIL=$((FAIL+1)); printf '  DENY bucket-policy-status\n       %s\n' "$out"
fi
run "bucket-cors" aws s3api get-bucket-cors --bucket "$BUCKET" --region "$REGION" --query 'CORSRules'
run "bucket-versioning" aws s3api get-bucket-versioning --bucket "$BUCKET" --region "$REGION"
run "bucket-encryption" aws s3api get-bucket-encryption --bucket "$BUCKET" --region "$REGION" --query 'ServerSideEncryptionConfiguration'
run "bucket-location" aws s3api get-bucket-location --bucket "$BUCKET" --region "$REGION" --query 'LocationConstraint'

printf '\n================================\n'
if [ "$FAIL" -eq 0 ]; then
  echo "All inspections succeeded."
else
  echo "$FAIL inspection(s) denied - attach infra/iam/inspect-readonly.json (see infra/iam/README.md)."
fi
