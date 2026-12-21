import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker'
import { useState } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import { authStyles } from '@/features/auth/auth-styles'
import { formatBirthday } from './birthday'
import { profileStyles } from './profile-styles'

interface BirthdayFieldProps {
  birthday: Date | undefined
  onChange(birthday: Date | undefined): void
}

/** The optional birthday picker. Only its month and day are ever shown; the year stays private. */
export function BirthdayField({ birthday, onChange }: BirthdayFieldProps) {
  const [isPicking, setIsPicking] = useState(false)

  function pick(event: DateTimePickerEvent, date?: Date) {
    // Android shows a dialog that closes on any answer; iOS shows the spinner until Done.
    if (Platform.OS !== 'ios') setIsPicking(false)
    if (event.type === 'set' && date !== undefined) onChange(date)
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={profileStyles.row}>
        <Text style={profileStyles.label}>Birthday</Text>
        {birthday !== undefined && <Pressable testID="birthday-clear" onPress={() => onChange(undefined)}><Text style={profileStyles.link}>Remove</Text></Pressable>}
      </View>
      <Pressable testID="birthday" accessibilityRole="button" style={profileStyles.fieldButton} onPress={() => setIsPicking(!isPicking)}>
        <Text style={birthday === undefined ? profileStyles.placeholderText : profileStyles.fieldButtonText}>
          {birthday === undefined ? 'Add your birthday' : `${formatBirthday({ month: birthday.getMonth() + 1, day: birthday.getDate() })}, ${birthday.getFullYear()}`}
        </Text>
      </Pressable>
      <Text style={profileStyles.hint}>Others only see the month and day. Your birth year stays private.</Text>
      {isPicking && (
        <DateTimePicker
          testID="birthday-picker" mode="date" value={birthday ?? new Date(2000, 0, 1)} maximumDate={new Date()}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'} onChange={pick}
        />
      )}
      {isPicking && Platform.OS === 'ios' && (
        <Pressable testID="birthday-done" style={authStyles.secondaryButton} onPress={() => setIsPicking(false)}>
          <Text style={authStyles.secondaryButtonText}>Done</Text>
        </Pressable>
      )}
    </View>
  )
}
