import { useEffect, useState } from 'react'
import { StyleSheet, Text } from 'react-native'
import { API_URL } from './api-url'
import { describeApiHealth, fetchApiHealth, type ApiHealth } from './fetch-api-health'

/** Shows whether the app reaches the API, checked once when the screen mounts. */
export function ApiHealthBadge() {
  const [health, setHealth] = useState<ApiHealth>()

  useEffect(() => {
    let isMounted = true
    fetchApiHealth(API_URL).then((result) => { if (isMounted) setHealth(result) })
    return () => { isMounted = false }
  }, [])

  const isHealthy = health?.isReachable === true && health.database === 'ok'
  return (
    <Text testID="api-health" style={[styles.badge, isHealthy ? styles.healthy : styles.unhealthy]}>
      {describeApiHealth(health)}
    </Text>
  )
}

const styles = StyleSheet.create({
  badge: { fontSize: 14 },
  healthy: { color: '#1a7f37' },
  unhealthy: { color: '#cf222e' },
})
