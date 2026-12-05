# PostHog warehouse source setup

Created 0 of 5 detected sources in PostHog. Credential prompts for Amazon S3 and Amazon SES were cancelled, so no source credentials were collected. Per the setup workflow, the remaining sources also need browser setup.

## Changes made

- No application code or environment files were changed.
- No data warehouse sources were created in PostHog.
- Created this report with browser handoffs for each detected source.

## Files modified or created

- Created `posthog-warehouse-report.md`.

## Manual next steps

Open each link while signed in to PostHog, enter the required credentials, choose the data to sync, and complete the connection:

- Amazon S3: https://us.i.posthog.com/project/792030/data-warehouse/new-source?kind=AmazonS3&utm_source=wizard&utm_campaign=warehouse-source
- Amazon SES: https://us.i.posthog.com/project/792030/data-warehouse/new-source?kind=AwsSes&utm_source=wizard&utm_campaign=warehouse-source
- DynamoDB: https://us.i.posthog.com/project/792030/data-warehouse/new-source?kind=DynamoDB&utm_source=wizard&utm_campaign=warehouse-source
- Expo (EAS): https://us.i.posthog.com/project/792030/data-warehouse/new-source?kind=Expo&utm_source=wizard&utm_campaign=warehouse-source
- Razorpay: https://us.i.posthog.com/project/792030/data-warehouse/new-source?kind=Razorpay&utm_source=wizard&utm_campaign=warehouse-source

For Amazon S3, use an IAM role or access keys with `s3:ListBucket` for the bucket and `s3:GetObject` for the imported objects. For Amazon SES, connect each AWS sending region separately and grant the IAM identity the SES read/list permissions shown in PostHog's connection form.
