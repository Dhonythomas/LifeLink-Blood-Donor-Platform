// Red-blood-cell (whole blood) compatibility rules.
// These follow standard transfusion guidelines but are informational only –
// a licensed blood bank / healthcare professional must always confirm a match.

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

/** For each RECIPIENT blood group: which DONOR groups can safely give red cells. */
export const RECEIVES_FROM = {
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-'],
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
};

/** For each DONOR blood group: which RECIPIENT groups can receive their red cells. */
export const CAN_DONATE_TO = Object.fromEntries(
  BLOOD_GROUPS.map((donor) => [donor, BLOOD_GROUPS.filter((r) => RECEIVES_FROM[r].includes(donor))]),
);

/** Donor groups that are compatible with a patient of `recipientGroup`. */
export const donorsFor = (recipientGroup) => RECEIVES_FROM[recipientGroup] ?? [];

/** Patient groups that can receive blood from a donor of `donorGroup`. */
export const recipientsFor = (donorGroup) => CAN_DONATE_TO[donorGroup] ?? [];

export const isCompatible = (donorGroup, recipientGroup) =>
  donorsFor(recipientGroup).includes(donorGroup);
