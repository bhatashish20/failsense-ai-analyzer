locals {
  oidc_issuer = startswith(data.aws_eks_cluster.eks_cluster.identity.0.oidc.0.issuer, "https://") ? trimprefix(data.aws_eks_cluster.eks_cluster.identity.0.oidc.0.issuer, "https://") : data.aws_eks_cluster.eks_cluster.identity.0.oidc.0.issuer
}
