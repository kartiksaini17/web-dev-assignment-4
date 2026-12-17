const { createApplication } = require('./src/app');

createApplication()
  .then(({ httpServer, config }) => {
    httpServer.once('error', (error) => {
      console.error(`[server] Could not listen on port ${config.port}: ${error.message}`);
      process.exitCode = 1;
    });
    httpServer.listen(config.port, () => {
      console.log(`[server] Secure Connect is running at http://localhost:${config.port}`);
    });
  })
  .catch((error) => {
    console.error('[server] Failed to start:', error.message);
    process.exitCode = 1;
  });
