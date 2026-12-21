import { router, Tabs } from 'expo-router'
import { useEffect } from 'react'
import { useSession } from '@/features/auth/session-provider'

/**
 * The persistent bottom tab bar: Home, Calendar, Create, Explore, Profile. Opens on Create when the
 * User just chose "Create your first event" at the end of profile setup.
 */
export default function TabsLayout() {
  const { stage } = useSession()
  const isLandingOnCreate = stage.status === 'signed-in' && stage.landing === 'create'

  useEffect(() => {
    if (isLandingOnCreate) router.navigate('/create')
  }, [isLandingOnCreate])

  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
      <Tabs.Screen name="create" options={{ title: 'Create' }} />
      <Tabs.Screen name="explore" options={{ title: 'Explore' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  )
}
