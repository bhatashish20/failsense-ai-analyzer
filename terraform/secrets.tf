
# secrets versions will be managed manually by the team for this secret
resource "aws_secretsmanager_secret" "service-secrets" {
  name = "${var.app_name}"
}

resource "aws_iam_role" "secret_store_reader_role" {
  name = "${var.app_name}-secret-store-reader-role"
  assume_role_policy = jsonencode({
    "Version" : "2012-10-17",
    "Statement" : [
      {
        "Effect" : "Allow",
        "Principal" : {
          "Federated" : "arn:aws:iam::${var.account_number}:oidc-provider/${local.oidc_issuer}",
        },
        "Action" : [
          "sts:AssumeRoleWithWebIdentity",
          "sts:AssumeRole"
        ]
        "Condition" : {
          "StringEquals" : {
            "${local.oidc_issuer}:aud" : "sts.amazonaws.com",
            "${local.oidc_issuer}:sub" : "system:serviceaccount:${var.app_name}:${var.app_name}"
          }
        }
      }
    ]
  })
}

data "aws_iam_policy_document" "read_secrets_policy_document" {
  # IAM user access to secrets
  statement {
    effect = "Allow"

    actions = [
      "secretsmanager:GetResourcePolicy",
      "secretsmanager:GetSecretValue",
      "secretsmanager:DescribeSecret",
      "secretsmanager:ListSecretVersionIds",
      "secretsmanager:BatchGetSecretValue",
      "secretsmanager:ListSecrets"
    ]

    resources = [
      "arn:aws:secretsmanager:${var.region}:${var.account_number}:secret:${var.app_name}*"
    ]
  }  
}

resource "aws_iam_policy" "read_secrets_policy" {
  name        = "${var.app_name}-read-secrets-policy"
  description = "IAM policy to allow read access to secrets"
  policy      = data.aws_iam_policy_document.read_secrets_policy_document.json
}

resource "aws_iam_role_policy_attachment" "read_secrets_policy_attachment" {
  role       = aws_iam_role.secret_store_reader_role.name
  policy_arn = aws_iam_policy.read_secrets_policy.arn
}