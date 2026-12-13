// The inputs of the form for each section
export const FIELDS: Record<string, { key: string; label: string; type: string }[]> = {
  drivers: [
    { key: 'name', label: 'Name', type: 'text' },
    { key: 'number', label: 'Car Number', type: 'number' },
    { key: 'team', label: 'Team', type: 'text' },
    { key: 'country', label: 'Nationality', type: 'text' },
    { key: 'points', label: 'Points', type: 'number' },
  ],
  teams: [
    { key: 'name', label: 'Name', type: 'text' },
    { key: 'country', label: 'Country', type: 'text' },
    { key: 'points', label: 'Points', type: 'number' },
  ],
  races: [
    { key: 'name', label: 'Name', type: 'text' },
    { key: 'round', label: 'Round', type: 'number' },
    { key: 'circuit', label: 'Circuit', type: 'text' },
    { key: 'location', label: 'Location', type: 'text' },
    { key: 'date', label: 'Date', type: 'date' },
  ],
  circuits: [
    { key: 'name', label: 'Name', type: 'text' },
    { key: 'location', label: 'Location', type: 'text' },
    { key: 'country', label: 'Country', type: 'text' },
    { key: 'type', label: 'Type', type: 'text' },
  ],
};
