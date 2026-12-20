// When a piece of local content applies: {year, minYear, maxYear, systems, requires, unless, unlessAny}, each optional. `requires` and `unless`
// name one flag of the story, `unlessAny` a list. Used by the seasonal incidents and by the written text of contracts.
export const storyRowApplies=(row,{year,systemId,flags={}},systems=row.systems)=>(row.year===undefined||row.year===year)&&
  (row.minYear===undefined||year>=row.minYear)&&(row.maxYear===undefined||year<=row.maxYear)&&(!systems||systems.includes(systemId))&&
  (!row.requires||!!flags[row.requires])&&(!row.unless||!flags[row.unless])&&(!row.unlessAny||!row.unlessAny.some(flag=>flags[flag]));
