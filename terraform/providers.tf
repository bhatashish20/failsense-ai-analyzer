terraform {
  cloud {
    organization = "entrata"
    workspaces {
      name = "microservice-k8s-node-template"
    }
  }
}

provider "aws" {
  region = var.region
  assume_role {
    role_arn = "arn:aws:iam::${var.account_number}:role/terraform-cloud"
    session_name = "terraform"
  }
  default_tags {
    tags = {
        "owner:department" = var.tag_owner-department
        "owner:name" = var.tag_owner-name
        "owner:contact" = var.tag_owner-contact
        "creator:method" = var.tag_creator-method
        "ent:product" = var.tag_ent-product
        "ent:service" = var.tag_ent-service
        "ent:env" = var.tag_environment
    }
  }
}