import { readCreateCommunityInput } from './create-community-input'

describe('readCreateCommunityInput', () => {
  it('reads the name, welcome description, Visibility and location', () => {
    expect(readCreateCommunityInput({ name: ' Brooklyn Runners ', welcomeDescription: 'Welcome!', visibility: 'Public', location: 'Brooklyn' }))
      .toEqual({ isValid: true, request: { name: 'Brooklyn Runners', welcomeDescription: 'Welcome!', visibility: 'Public', location: 'Brooklyn' } })
  })

  it('leaves out a blank welcome description and location', () => {
    expect(readCreateCommunityInput({ name: 'Book club', welcomeDescription: ' ', visibility: 'Private', location: '' }))
      .toEqual({ isValid: true, request: { name: 'Book club', welcomeDescription: null, visibility: 'Private', location: null } })
  })

  it('asks for a name', () => {
    expect(readCreateCommunityInput({ name: '', welcomeDescription: '', visibility: 'Private', location: '' }))
      .toEqual({ isValid: false, message: 'Give your Community a name' })
  })
})
