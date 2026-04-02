variable "region" {
  type        = string
  default     = "us-east-1"
  description = "The region where the resource should exist."
}
variable "account_number" {
  type        = string
  description = "The AWS account number."
}
variable "app_name" {
  type        = string
  description = "The name of the application. Used as a base for resource names."
}
variable "cluster_name" {
  type        = string
  description = "The name of the EKS cluster."
}
variable "iam_user_name" {
  type        = string
  description = "The name of the IAM user for github access if reusing a user rather than creating a new one"
  default     = ""
}

#####################################
## START Entrata Tagging Variables ##
#####################################
variable "tag_owner-department" {
  type        = string
  description = "The department requesting/owning this asset. (Must be one of: sre, dev, dba)."
}
variable "tag_owner-name" {
  type        = string
  description = "Name or username of the individual who owns the resource. (e.g. ben blaker, bblaker)."
}
variable "tag_owner-contact" {
  type        = string
  description = "Name or username of the individual to contact for billing or other concerns."
}
#This should be set by default via a TF_VAR exported/set by the operator running Terraform.
variable "tag_creator_name" { #creator_name vs creator-name, due to Bash failure on export on '-'
  type        = string
  description = "Name or username of the individual who created the resource."
  default     = ""
}
variable "tag_creator-method" {
  type        = string
  description = "Method of asset creation.  (Must be one of:  console, api, cln, tf, salt, bref)."
  default     = "tf"
}
variable "tag_ent-product" {
  type        = string
  description = "Related Entrata product. (e.g. rp, ri, ent-core)."
}
variable "tag_ent-service" {
  type        = string
  description = "A sub-classification of product. A specific feature or service under the product (e.g. events, affordable, dashboard)."
}
variable "tag_environment" {
  type        = string
  description = "The environment where the resource will exist."
}
variable "map_tag" {
  type        = string
  description = "already defined, do not change"
}
###################################
## END Entrata Tagging Variables ##
###################################