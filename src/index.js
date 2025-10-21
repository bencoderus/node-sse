import express from 'express'
import cors from 'cors'
import { randomUUID } from 'crypto'
import { type } from 'os'

const app = express()

app.use(cors())
app.use(express.json())

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const messages = new Map()
const activeStreams = new Map()
const activeIntervals = new Map()

app.post('/send', (req, res) => {
  if (!req.body || !req.body.message) {
    return res.status(400).json({ error: 'No message provided' })
  }

  const messageId = randomUUID()

  messages.set(messageId, {
    message: req.body.message,
    timestamp: new Date(),
    processed: false
  })

  res.status(201).json({
    status: 'ok',
    messageId: messageId
  })
})

app.get('/stream/:messageId', (req, res) => {
  const messageId = req.params.messageId

  if (!messages.has(messageId)) {
    return res.status(404).json({ error: 'Message not found' })
  }

  const messageData = messages.get(messageId)

  if (messageData.processed) {
    return res.status(409).json({ error: 'Message already processed' })
  }

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('Access-Control-Allow-Origin', '*')

  messageData.processed = true
  activeStreams.set(messageId, res)

  console.log(`Starting stream for message ID: ${messageId}`)

  let i = 0
  const message = messageData.message

  const interval = setInterval(() => {
    if (i < message.length) {
      res.write(
        `data: ${JSON.stringify({
          messageId: messageId,
          chunk: message[i],
          position: i,
          total: message.length
        })}\n\n`
      )
      i++
    } else {
      res.write(
        `data: ${JSON.stringify({
          messageId: messageId,
          chunk: '[DONE]',
          position: i,
          total: message.length
        })}\n\n`
      )
      if (activeIntervals.has(messageId)) {
        clearInterval(activeIntervals.get(messageId))
        activeIntervals.delete(messageId)
      }
      activeStreams.delete(messageId)
      res.end()
    }
  }, 200)

  activeIntervals.set(messageId, interval)

  req.on('close', () => {
    console.log(`Client disconnected from stream: ${messageId}`)
    if (activeIntervals.has(messageId)) {
      clearInterval(activeIntervals.get(messageId))
      activeIntervals.delete(messageId)
    }
    activeStreams.delete(messageId)
  })
})

app.get('/stream/progress/:messageId', async (req, res) => {
  const messageId = req.params.messageId

  if (!messages.has(messageId)) {
    return res.status(404).json({ error: 'Message not found' })
  }

  const messageData = messages.get(messageId)

  if (messageData.processed) {
    return res.status(409).json({ error: 'Message already processed' })
  }

  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('Access-Control-Allow-Origin', '*')

  messageData.processed = true
  activeStreams.set(messageId, res)

  console.log(`Starting stream for message ID: ${messageId}`)

  const message = messageData.message

  for (let j = 1; j <= 100; j++) {
    res.write(
      `data: ${JSON.stringify({
        messageId,
        type: 'progress',
        completed: j===100,
        chunk: `Processing request ${j}%`,
        position: j,
        total: message.length
      })}\n\n`
    )

    await sleep(100)
  }

  const messageArray = message.split(' ')

  for (let k = 0; k < messageArray.length; k++) {
    res.write(
      `data: ${JSON.stringify({
        messageId,
        type: 'result',
        completed: k===messageArray.length - 1,
        chunk: `${messageArray[k]} `,
        position: k,
        total: message.length
      })}\n\n`
    )

    await sleep(200)
  }

  res.write(
    `data: ${JSON.stringify({
      messageId,
      chunk: message,
      completed: true,
      total: message.length
    })}\n\n`
  )

  res.end()

  req.on('close', () => {
    console.log(`Client disconnected from stream: ${messageId}`)
    if (activeIntervals.has(messageId)) {
      clearInterval(activeIntervals.get(messageId))
      activeIntervals.delete(messageId)
    }
    activeStreams.delete(messageId)
  })
})

// app.get('/status/:messageId', (req, res) => {
//   const messageId = req.params.messageId;

//   if (!messages.has(messageId)) {
//     return res.status(404).json({ error: 'Message not found' });
//   }

//   const messageData = messages.get(messageId);
//   const isStreaming = activeStreams.has(messageId);

//   res.json({
//     messageId: messageId,
//     message: messageData.message,
//     processed: messageData.processed,
//     isStreaming: isStreaming,
//     timestamp: messageData.timestamp
//   });
// });

app.listen(4400, () => {
  console.log('Server is running on http://localhost:4400')
})
