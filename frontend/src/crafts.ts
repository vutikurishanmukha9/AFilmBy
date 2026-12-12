export const filmCrafts = [
  { id: 'direction', name: 'Direction', roles: 'Directors and Assistant Directors' },
  { id: 'writing', name: 'Story & Screenplay Writing', roles: 'Writers and Dialogue Writers' },
  { id: 'production', name: 'Production', roles: 'Producers and Production Executives' },
  { id: 'acting', name: 'Acting', roles: 'Lead Actors and Supporting Cast' },
  { id: 'cinematography', name: 'Cinematography', roles: 'Directors of Photography and Camera Crew' },
  { id: 'editing', name: 'Editing', roles: 'Film Editors and Assistant Editors' },
  { id: 'music', name: 'Music', roles: 'Music Directors, Composers, and Singers' },
  { id: 'art-direction', name: 'Art Direction', roles: 'Production Designers and Set Builders' },
  { id: 'audiography', name: 'Audiography', roles: 'Sound Engineers, Recordists, and Sound Designers' },
  { id: 'choreography', name: 'Choreography', roles: 'Dance Directors and Assistant Choreographers' },
  { id: 'stunt-direction', name: 'Stunt Direction', roles: 'Action Choreographers and Stunt Performers' },
  { id: 'costumes', name: 'Costume Designing', roles: 'Costume Designers and Tailors' },
  { id: 'makeup', name: 'Makeup', roles: 'Makeup Artists and Hair Stylists' },
  { id: 'dubbing', name: 'Dubbing Artists', roles: 'Voiceover Artists' },
  { id: 'still-photography', name: 'Still Photography', roles: 'On-set and Promotional Photographers' },
  { id: 'publicity', name: 'Publicity Designing', roles: 'Poster Designers and Marketing Creatives' },
  { id: 'production-assistance', name: 'Production Assistance', roles: 'Set Assistants and Floor Coordinators' },
  { id: 'production-women', name: 'Production Women', roles: 'Female Set Assistants and Utility Staff' },
  { id: 'studio-workers', name: 'Studio Workers', roles: 'Floor Staff, Carpenters, and Stagehands' },
  { id: 'outdoor-lightmen', name: 'Outdoor Lightmen', roles: 'Gaffers and Lighting Technicians' },
  { id: 'outdoor-unit', name: 'Outdoor Unit Technicians', roles: 'Camera, Grip, and Generator Operators' },
  { id: 'junior-artists', name: 'Junior Artists', roles: 'Background Extras and Crowd Performers' },
  { id: 'junior-artist-agents', name: 'Junior Artist Agents', roles: 'Coordinators who supply background artists' },
  { id: 'cinema-drivers', name: 'Cinema Drivers', roles: 'Drivers transporting cast, crew, and heavy equipment' },
] as const

export type CraftId = (typeof filmCrafts)[number]['id']
export type CraftAssignment = { id: string; craftId: CraftId; name: string; role: string; notes: string }
