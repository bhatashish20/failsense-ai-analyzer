# Configuring External Secrets

Secrets will be pulled down and added to a kubernetes secret in your namespace that has the same name as your application.

Add your project to terraform cloud: https://app.terraform.io/app/entrata/workspaces

Populate the workspace variables.

| Variable       | Description                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| account_number | AWS account number of where your cluster lives.                                                                                                   |
| app_name       | The name of your application and namespace should be the same name as your repository. If they are different you'll need to modify the terraform. |
| cluster_name   | The name of the cluster we are deploying to.                                                                                                      |

Add your secrets to the secret created. |

Configure external secrets in your helm values files:

```yaml
# External Secrets Configuration
externalSecrets:
  # arn from terraform output.
  role: arn:aws:iam::{account}:role/{service name}-secret-store-reader-role
  enabled: true
  region: us-east-1
```

Validate that the deployment has a reference to the secrets.

```yaml
apiVersion: v1
kind: Pod
spec:
  containers:
    - env:
      envFrom:
        - secretRef:
            name: { service name }
```

Secrets should be available as environment variables.
