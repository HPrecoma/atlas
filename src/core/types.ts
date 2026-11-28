export type LearningStatus = 'candidate' | 'verified' | 'rejected';
export interface LearningRecord {
  id: string; createdAt: string; source: 'user' | 'model' | 'diagnostic' | 'task';
  topic: string; context: string; lesson: string; evidence: string;
  status: LearningStatus; confidence: number; tags: string[];
  outcome?: string;
}
export interface SkillDocument { name: string; description: string; body: string; }
