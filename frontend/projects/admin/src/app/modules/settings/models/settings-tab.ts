// The settings screen splits what the admin can change into tabs.
export enum SettingsTab {
  General = 'general',
  Privacy = 'privacidad',
  Turnos = 'turnos',
  Facturacion = 'facturacion',
}

export const settingsTabLabels: Record<SettingsTab, string> = {
  [SettingsTab.General]: 'General',
  [SettingsTab.Privacy]: 'Privacidad',
  [SettingsTab.Turnos]: 'Turnos',
  [SettingsTab.Facturacion]: 'Facturación',
};
