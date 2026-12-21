import { StyleSheet } from 'react-native'

export const settingsStyles = StyleSheet.create({
  screen: { flexGrow: 1, padding: 16, gap: 4, backgroundColor: '#fff' },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#ddd',
  },
  rowText: { fontSize: 16, color: '#111' },
  chevron: { fontSize: 18, color: '#999' },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: '#777', textTransform: 'uppercase', marginTop: 16, marginBottom: 4 },
  hint: { fontSize: 14, color: '#777', paddingVertical: 8 },
  error: { fontSize: 14, color: '#cf222e', paddingVertical: 8 },
  action: { fontSize: 15, fontWeight: '600', color: '#0969da' },
  logOut: { fontSize: 16, fontWeight: '600', color: '#cf222e' },
  check: { fontSize: 16, fontWeight: '700', color: '#0969da' },
})
