export enum AppState {
  LANDING = 'LANDING',
  RUNNING = 'RUNNING',
  COMPLETED = 'COMPLETED',
  SETTINGS = 'SETTINGS'
}

export enum TimerMode {
  WORK = 'WORK',
  BREAK = 'BREAK'
}

export interface SessionConfig {
  totalSessions: number;
}