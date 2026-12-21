/** Where the app reaches the API. The iOS Simulator shares the Mac's localhost. */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000'
