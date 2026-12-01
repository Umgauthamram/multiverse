// Public transport data. Database identifiers and private task data stay server-side.
export interface SceneOperation {
  id: string;
  line: string;
  storyId: string;
  quarter: number;
  idx: number;
  quarterSize?: number;
}
