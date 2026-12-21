// Runs inside the sandboxed iframe (sandbox.ts) and starts one worker per run. WORKER_SOURCE is
// defined by the page. A worker is stopped after its first message or on timeout; a live one goes
// on until it fails, stops answering or is stopped by the page.
{
  const TIMEOUT_MS = 1000
  const CHECK_MS = 500
  /** Checks that may stay unanswered. They are counted, so a sleeping computer stops nothing. */
  const MAX_UNANSWERED = 2
  /** Between two checks. More would keep this frame, and with it the page, busy. */
  const MAX_MESSAGES = 500
  const TOO_LONG = { type: 'error', message: 'Stopped: the code ran for too long' }
  const workerUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }))
  let current = null

  function stop() {
    current?.worker.terminate()
    clearTimeout(current?.timeout)
    clearInterval(current?.check)
    current = null
  }

  function start(id, run) {
    const worker = new Worker(workerUrl)
    let isStarted = false
    let messages = 0
    let sent = 0
    let answered = 0

    const send = (message) => parent.postMessage({ id, message }, '*')
    const finish = (message) => {
      stop()
      send(message)
    }

    const check = () => {
      if (sent - answered >= MAX_UNANSWERED) return finish(TOO_LONG)
      messages = 0
      worker.postMessage({ type: 'ping', count: ++sent })
    }

    worker.onmessage = ({ data }) => {
      if (data?.type === 'pong') {
        if (data.count > answered && data.count <= sent) answered = data.count
      } else if (!run.live || data?.type === 'error') return finish(data)
      else send(data)

      if (++messages > MAX_MESSAGES) {
        return finish({ type: 'error', message: 'Stopped: the code sent too many messages' })
      }
      if (isStarted) return
      isStarted = true
      clearTimeout(current.timeout)
      current.check = setInterval(check, CHECK_MS)
    }
    worker.onerror = (event) => {
      event.preventDefault()
      finish({ type: 'error', message: event.message || 'The code could not be run' })
    }
    worker.onmessageerror = () => finish({ type: 'error', message: 'The code could not be run' })

    current = { id, worker, timeout: setTimeout(() => finish(TOO_LONG), TIMEOUT_MS) }
    worker.postMessage(run)
  }

  addEventListener('message', (event) => {
    if (event.source !== parent) return
    const { id, run, input } = event.data
    if (input) {
      if (current?.id === id) current.worker.postMessage(input)
      return
    }
    stop()
    if (run) start(id, run)
  })

  parent.postMessage({ ready: true }, '*')
}
