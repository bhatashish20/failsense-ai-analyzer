#Run envconsul and start node
echo "Vault Address $INIT_VAULT_ADDR"
envconsul -secret=$INIT_SECRET_PATH -vault-addr=$INIT_VAULT_ADDR -vault-token=$INIT_VAULT_TOKEN -no-prefix -log-level=info -exec="${RUN_COMMAND:-'java -jar /app/sdet-analytics-0.0.1-SNAPSHOT.jar'}"  -upcase -vault-retry-attempts=1 -vault-retry
