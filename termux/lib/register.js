export function createRegistrar(config, tools) {
  let timer;
  let generation = 0;

  const definitions = [...tools.values()].map(({ name, description, inputSchema }) => ({
    name,
    description,
    inputSchema
  }));

  const stop = () => {
    generation++;
    clearTimeout(timer);
  };

  const start = (url) => {
    stop();
    const current = generation;
    let connected = false;

    const send = async () => {
      let ok = false;
      try {
        const response = await fetch(`${config.workerUrl}/termux/register`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${config.key}` },
          body: JSON.stringify({ url, tools: definitions }),
          signal: AbortSignal.timeout(10000)
        });
        ok = response.ok;
        if (!ok) console.error(`Registration with Worker rejected: HTTP ${response.status}`);
      } catch (error) {
        console.error(`Registration with Worker failed: ${error.message}`);
      }
      if (current !== generation) return;
      if (ok && !connected) console.log("Tunnel URL sent to Worker");
      connected = ok;
      timer = setTimeout(send, ok ? 60000 : 5000);
    };

    send();
  };

  return { start, stop };
}
