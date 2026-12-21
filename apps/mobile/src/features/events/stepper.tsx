import { Pressable, Text, View } from 'react-native'
import { eventStyles } from './event-styles'

/** A − count + control. `testID` names it; its buttons are `${testID}-decrease` and `${testID}-increase`. */
export function Stepper({ testID, label, count, canDecrease, canIncrease, onStep }: {
  testID: string
  label: string
  count: number
  canDecrease: boolean
  canIncrease: boolean
  onStep: (step: number) => void
}) {
  return (
    <View testID={testID} style={[eventStyles.row, eventStyles.stepper]}>
      <Text style={[eventStyles.detail, eventStyles.rowItem]}>{label}</Text>
      <StepButton testID={`${testID}-decrease`} symbol="−" accessibilityLabel={`Fewer ${label}`} isEnabled={canDecrease} onPress={() => onStep(-1)} />
      <Text testID={`${testID}-count`} style={eventStyles.stepperCount}>{count}</Text>
      <StepButton testID={`${testID}-increase`} symbol="+" accessibilityLabel={`More ${label}`} isEnabled={canIncrease} onPress={() => onStep(1)} />
    </View>
  )
}

function StepButton({ testID, symbol, accessibilityLabel, isEnabled, onPress }: {
  testID: string
  symbol: string
  accessibilityLabel: string
  isEnabled: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled: !isEnabled }}
      disabled={!isEnabled} style={[eventStyles.stepperButton, !isEnabled && eventStyles.disabled]} onPress={onPress}
    >
      <Text style={eventStyles.tabText}>{symbol}</Text>
    </Pressable>
  )
}
