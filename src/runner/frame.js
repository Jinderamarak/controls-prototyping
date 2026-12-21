// Runs inside the sandboxed iframe (sandbox.ts) and starts one worker per run. WORKER_SOURCE is
// defined by the page. A worker is stopped after its first message or on timeout.
{
  const TIMEOUT_MS = 1000
  const workerUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }))
  let stop = () => {}

  addEventListener('message', (event) => {
    if (event.source !== parent) return
    const { id, code } = event.data
    stop()

    const worker = new Worker(workerUrl)
    const finish = (result) => {
      stop()
      parent.postMessage({ id, result }, '*')
    }
    const timer = setTimeout(
      () => finish({ type: 'error', message: 'Stopped: the code ran for too long' }),
      TIMEOUT_MS,
    )
    stop = () => {
      clearTimeout(timer)
      worker.terminate()
    }
    worker.onmessage = ({ data }) => finish(data)
    worker.onerror = (event) => {
      event.preventDefault()
      finish({ type: 'error', message: event.message || 'The code could not be run' })
    }
    worker.onmessageerror = () => finish({ type: 'error', message: 'The code could not be run' })
    worker.postMessage(code)
  })

  parent.postMessage({ ready: true }, '*')
}
