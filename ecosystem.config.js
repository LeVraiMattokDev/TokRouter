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
      // Une erreur au démarrage (configuration invalide, migration non
      // appliquée) faisait relancer le processus en boucle serrée : les logs
      // se remplissaient de la même trace des centaines de fois et `pm2 list`
      // affichait toujours « online ». Après 10 échecs rapprochés, PM2 passe
      // l'application en `errored` et s'arrête — l'erreur reste lisible en
      // tête de log et le problème est visible d'un coup d'œil.
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: "20s",
      env: {
        PORT: 3000,
        NODE_ENV: "production",
      },
    },
  ],
};
