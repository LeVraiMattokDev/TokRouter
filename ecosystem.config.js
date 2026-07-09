module.exports = {
  apps: [
    {
      name: "tokrouter",
      script: "node_modules/next/dist/bin/next",
      args: "start",
      instances: "max", // Utilise tous les cœurs CPU disponibles (cluster mode)
      exec_mode: "cluster", // Permet la répartition de charge sans interruption (zero-downtime reload)
      watch: false,
      max_memory_restart: "1G",
      env: {
        PORT: 3000,
        NODE_ENV: "production",
      },
    },
  ],
};
