# AWS deployment preparation

The application is configured for a static frontend and a separate Express API. No AWS resources are created by this repository. Provisioning needs an approved AWS account/region, a MongoDB deployment, and a production HTTPS origin before it is safe to expose the app.

## Production topology

- Build the frontend and host the static files in a private S3 bucket behind CloudFront. Configure CloudFront to return `index.html` for the React Router `/tasks/:taskId` paths.
- Run the backend Docker image on EC2. Prefer an EC2 instance profile and Systems Manager Session Manager instead of SSH keys.
- Put an HTTPS load balancer/API domain in front of EC2. Set the frontend's `VITE_API_URL` to `https://<api-host>/api` and the backend's `CORS_ORIGINS` to the CloudFront frontend origin.
- Use MongoDB Atlas or a managed MongoDB service with TLS and a narrowly scoped database user. Restrict database network access to the application's egress IPs.
- Store `MONGODB_URI`, `JWT_SECRET`, and `ADMIN_EMAIL` in AWS Secrets Manager/SSM Parameter Store; never put secret values in this repository, a Docker image, or user data.

## Build and upload the frontend

From `frontend/`, set `VITE_API_URL` to the final HTTPS API base, then run:

```powershell
npm ci
npm run lint
npm run build
aws s3 sync .\dist s3://<frontend-bucket> --delete
aws cloudfront create-invalidation --distribution-id <distribution-id> --paths "/*"
```

Keep S3 Block Public Access enabled and use CloudFront Origin Access Control. Configure CloudFront error responses for SPA routes so direct `/tasks/<id>` links load `index.html`.

## Build and run the API image

From the repository root:

```powershell
docker build -t devtask-api .\backend
```

Push the image to a private ECR repository and run it on EC2 with the production environment values injected from Secrets Manager. The container listens on port `3000`; expose it only through the HTTPS load balancer. The instance role should include `AmazonSSMManagedInstanceCore` plus `secretsmanager:GetSecretValue` limited to the app's secret ARN.

`iam-policy-template.json` is a least-privilege starting point for a frontend deployment principal. Replace every placeholder with resource-specific values and add an OIDC trust policy restricted to this repository and the deployment branch. Do not use long-lived IAM user access keys for GitHub Actions.

## Remaining setup

Before applying infrastructure or sending production traffic, choose the AWS region, confirm the account and cost budget, create the MongoDB service, choose the API HTTPS domain/certificate, and approve the deployment method. This repo intentionally does not guess those values or provision billable resources.
