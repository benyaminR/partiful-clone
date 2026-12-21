import { StyleSheet } from 'react-native'

/** The look shared by profile setup, its prompts and the profile editor. */
export const profileStyles = StyleSheet.create({
  screen: { flexGrow: 1, padding: 24, gap: 16, backgroundColor: '#fff' },
  centered: { flex: 1, padding: 24, gap: 16, justifyContent: 'center', backgroundColor: '#fff' },
  title: { fontSize: 28, fontWeight: '700', textAlign: 'center' },
  subtitle: { fontSize: 16, color: '#555', textAlign: 'center' },
  label: { fontSize: 14, fontWeight: '600', color: '#333' },
  hint: { fontSize: 13, color: '#777' },
  photoButton: { alignItems: 'center', gap: 8 },
  photoButtonText: { color: '#0969da', fontSize: 15, fontWeight: '600' },
  fieldButton: { borderWidth: 1, borderColor: '#ccc', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  fieldButtonText: { fontSize: 16 },
  placeholderText: { fontSize: 16, color: '#999' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { color: '#0969da', fontSize: 14, fontWeight: '600' },
})
