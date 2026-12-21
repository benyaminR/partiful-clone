import type { OwnProfile } from '@partiful-clone/shared'
import { useState } from 'react'
import { Pressable, ScrollView, Text, TextInput } from 'react-native'
import { authStyles } from '@/features/auth/auth-styles'
import { useSession } from '@/features/auth/session-provider'
import { Avatar } from './avatar'
import { parseBirthday } from './birthday'
import { BirthdayField } from './birthday-field'
import { updateProfile, uploadProfilePhoto } from './profile-api'
import { readProfileInput } from './profile-input'
import { choosePhoto } from './profile-photo-picker'
import { profileStyles } from './profile-styles'

interface ProfileFieldsProps {
  profile: OwnProfile
  submitLabel: string
  onSaved(profile: OwnProfile): void
}

/** The profile fields: photo, first and last name, birthday and phone number. Used at setup and to edit later. */
export function ProfileFields({ profile, submitLabel, onSaved }: ProfileFieldsProps) {
  const { signedInFetch, keepProfile } = useSession()
  const [firstName, setFirstName] = useState(profile.firstName ?? '')
  const [lastName, setLastName] = useState(profile.lastName ?? '')
  const [birthday, setBirthday] = useState(profile.birthday === null ? undefined : parseBirthday(profile.birthday))
  const [phone, setPhone] = useState(profile.phone ?? '')
  const [message, setMessage] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  async function changePhoto() {
    const photo = await choosePhoto()
    if (photo === undefined) return
    setIsSaving(true)
    const result = await uploadProfilePhoto(signedInFetch, photo)
    setIsSaving(false)
    if (!result.isSaved) return setMessage(result.message)
    setMessage(undefined)
    keepProfile(result.profile)
  }

  async function save() {
    const input = readProfileInput({ firstName, lastName, birthday, phone })
    if (!input.isValid) return setMessage(input.message)
    setIsSaving(true)
    const result = await updateProfile(signedInFetch, input.request)
    setIsSaving(false)
    if (!result.isSaved) return setMessage(result.message)
    keepProfile(result.profile)
    onSaved(result.profile)
  }

  return (
    <ScrollView contentContainerStyle={profileStyles.screen} keyboardShouldPersistTaps="handled">
      <Pressable testID="profile-photo" accessibilityRole="button" style={profileStyles.photoButton} onPress={changePhoto} disabled={isSaving}>
        <Avatar avatarUrl={profile.avatarUrl} firstName={firstName} lastName={lastName} />
        <Text style={profileStyles.photoButtonText}>{profile.avatarUrl === null ? 'Add a photo' : 'Change photo'}</Text>
      </Pressable>
      <TextInput
        testID="profile-first-name" style={authStyles.input} placeholder="First name" value={firstName}
        onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName"
      />
      <TextInput
        testID="profile-last-name" style={authStyles.input} placeholder="Last name" value={lastName}
        onChangeText={setLastName} autoComplete="family-name" textContentType="familyName"
      />
      <BirthdayField birthday={birthday} onChange={setBirthday} />
      <Text style={profileStyles.label}>Phone number (optional)</Text>
      <TextInput
        testID="profile-phone" style={authStyles.input} placeholder="+1 212 555 0100" value={phone}
        onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber"
      />
      <Text style={profileStyles.hint}>Only used to match you with Users who have your number in their contacts. Never shown to other Users.</Text>
      {message !== undefined && <Text testID="profile-error" style={authStyles.error}>{message}</Text>}
      <Pressable
        testID="profile-save" accessibilityRole="button" disabled={isSaving}
        style={[authStyles.primaryButton, isSaving && authStyles.disabled]} onPress={save}
      >
        <Text style={authStyles.primaryButtonText}>{submitLabel}</Text>
      </Pressable>
    </ScrollView>
  )
}
