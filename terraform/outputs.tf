output "secret_store_role" {
  value = aws_iam_role.secret_store_reader_role.arn
  description = "The ARN of the IAM role for the secret store"
}