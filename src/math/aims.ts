export interface AimsParams {
  actor: string;
  input: string;
  mission: string;
  shape: string;
}

export function buildAimsPrompt(p: AimsParams): string {
  const actor = p.actor.trim() || 'Ekspert kryptowalutowy';
  const input = p.input.trim() || 'Bieżące dane rynkowe i on-chain';
  const mission = p.mission.trim() || 'Przeanalizuj sytuację i oceń ryzyko';
  const shape = p.shape.trim() || 'Zwięzły raport w punktach z wnioskiem końcowym';
  return `Act as: ${actor}\nInput: ${input}\nMission: ${mission}\nShape: ${shape}`;
}
