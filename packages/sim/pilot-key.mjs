/** The id a mission run keeps for a pilot: the legal identity when there is one, else the seat. */
export const missionPilotKey=pilot=>pilot.legalId || pilot.id;
