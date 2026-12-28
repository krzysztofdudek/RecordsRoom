/** Every fault there is. A fault says what broke and never a word that somebody wrote. */
export type FaultLine = 'a leave that the wall did not give' | 'a damaged file of the records' | 'records without their state' | 'a damaged index' | 'an index whose words were read in another way';
/** What only a defect or a damaged file can cause. Nobody catches it but the door. A refusal is returned. */
export const fault = (what: FaultLine) => Object.assign(new Error(what), { name: 'Fault' });
