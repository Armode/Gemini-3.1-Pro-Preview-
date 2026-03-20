
export enum Role {
  USER = 'user',
  MODEL = 'model',
  SYSTEM = 'system'
}

export interface Message {
  id: string;
  role: Role;
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: Date;
}

export type Mood = 'light' | 'dark';

export interface GameState {
  dreamState: {
    dreamText: string;
  };
}

export type GameObjectType = 'player' | 'wall' | 'box' | 'goal' | 'enemy' | 'empty';

export interface GameObject {
  id: string;
  x: number;
  y: number;
  type: GameObjectType;
}

export interface LevelRules {
  winCondition: 'reach_goal' | 'collect_all';
  loseCondition: 'touch_enemy';
}

export interface Level {
  id?: string;
  authorId: string;
  authorName: string;
  name: string;
  gridWidth: number;
  gridHeight: number;
  objects: GameObject[];
  rules: LevelRules;
  createdAt: string;
  isPublic: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  createdAt: string;
}

