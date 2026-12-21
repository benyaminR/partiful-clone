// Live updates over WebSocket (SPEC 1, Realtime): the open Event page's Activity Feed, and later Community Rooms.
// A socket listens to one topic, e.g. `event:{id}`; whatever is published to the topic goes to every socket on it.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { WebSocket } from '@fastify/websocket'
import type { ApiError, SessionUser } from '@partiful-clone/shared'
import { readSignedInUser } from './sessions.ts'

/** The sockets listening to each topic. */
export interface LiveUpdates {
  /** Sends `message`, as JSON, to every socket listening to `topic`. */
  publish(topic: string, message: unknown): void
  /** Makes `socket` listen to `topic` until it closes. */
  listen(topic: string, socket: WebSocket): void
}

export function createLiveUpdates(): LiveUpdates {
  const listeners = new Map<string, Set<WebSocket>>()
  return {
    publish(topic, message) {
      const data = JSON.stringify(message)
      for (const socket of listeners.get(topic) ?? []) {
        if (socket.readyState === socket.OPEN) socket.send(data)
      }
    },
    listen(topic, socket) {
      const sockets = listeners.get(topic) ?? new Set()
      listeners.set(topic, sockets.add(socket))
      socket.on('close', () => {
        sockets.delete(socket)
        if (sockets.size === 0) listeners.delete(topic)
      })
    },
  }
}

/** The topic a signed-in User may listen to, or why they may not. */
export type TopicAccess = { topic: string } | { statusCode: number, error: ApiError }

/**
 * Registers a WebSocket route at `path` on an app that has `@fastify/websocket`. The upgrade request must carry a
 * signed-in User's `Authorization: Bearer <access token>` header, else it is answered 401 and no socket opens;
 * `findTopic` then picks the topic the socket listens to, or refuses it.
 */
export function registerLiveRoute<Params>(
  app: FastifyInstance,
  { path, accessTokenSecret, liveUpdates, findTopic }: {
    path: string
    accessTokenSecret: string
    liveUpdates: LiveUpdates
    findTopic: (user: SessionUser, params: Params) => Promise<TopicAccess>
  },
): void {
  const topics = new WeakMap<FastifyRequest, string>()

  async function authorize(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    // The route's path declares the params `findTopic` reads.
    const access = await findTopic(user, request.params as Params)
    if ('error' in access) return reply.code(access.statusCode).send(access.error)
    topics.set(request, access.topic)
  }

  app.get(path, { websocket: true, preValidation: authorize }, (socket, request) => {
    const topic = topics.get(request)
    if (topic === undefined) socket.close()
    else liveUpdates.listen(topic, socket)
  })
}

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }
