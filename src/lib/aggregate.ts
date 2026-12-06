import type { Constituency, District, Mandal, Village } from '../types'
import { pctOf } from './format'

export interface Aggregate {
  population: number
  sc: number
  st: number
  scSt: number
  scPct: number | null
  stPct: number | null
  scStPct: number | null
  scMale: number
  scFemale: number
  stMale: number
  stFemale: number
  male: number | null
  female: number | null
  urban: number
  rural: number
  urbanPct: number | null
  ruralPct: number | null
  muslim: number | null
  muslimPct: number | null
  electors: number | null
  votesPolled: number | null
  turnoutPct: number | null
  boothElectors: number | null
  boothCount: number
  boothCoveredMandals: number
  mandalCount: number
  villageCount: number
}

function finished(
  partial: Omit<Aggregate, 'scPct' | 'stPct' | 'scStPct' | 'urbanPct' | 'ruralPct' | 'muslimPct'>,
): Aggregate {
  return {
    ...partial,
    scPct: pctOf(partial.sc, partial.population),
    stPct: pctOf(partial.st, partial.population),
    scStPct: pctOf(partial.scSt, partial.population),
    urbanPct: pctOf(partial.urban, partial.population),
    ruralPct: pctOf(partial.rural, partial.population),
    muslimPct: pctOf(partial.muslim, partial.population),
  }
}

export function aggregateMandals(mandals: Mandal[]): Aggregate {
  const sum = (pick: (mandal: Mandal) => number): number =>
    mandals.reduce((total, mandal) => total + pick(mandal), 0)
  const withBooths = mandals.filter((mandal) => mandal.boothElectors !== null)
  return finished({
    population: sum((mandal) => mandal.population),
    sc: sum((mandal) => mandal.sc),
    st: sum((mandal) => mandal.st),
    scSt: sum((mandal) => mandal.scSt),
    scMale: sum((mandal) => mandal.scMale),
    scFemale: sum((mandal) => mandal.scFemale),
    stMale: sum((mandal) => mandal.stMale),
    stFemale: sum((mandal) => mandal.stFemale),
    male: null,
    female: null,
    urban: sum((mandal) => mandal.urban),
    rural: sum((mandal) => mandal.rural),
    muslim: mandals.some((mandal) => mandal.muslim !== null)
      ? sum((mandal) => mandal.muslim ?? 0)
      : null,
    electors: null,
    votesPolled: null,
    turnoutPct: null,
    boothElectors: withBooths.length ? withBooths.reduce((total, mandal) => total + (mandal.boothElectors ?? 0), 0) : null,
    boothCount: sum((mandal) => mandal.boothCount),
    boothCoveredMandals: withBooths.length,
    mandalCount: mandals.length,
    villageCount: 0,
  })
}

export function aggregateVillages(villages: Village[]): Aggregate {
  const sum = (pick: (village: Village) => number): number =>
    villages.reduce((total, village) => total + pick(village), 0)
  return finished({
    population: sum((village) => village.population),
    sc: sum((village) => village.sc),
    st: sum((village) => village.st),
    scSt: sum((village) => village.scSt),
    scMale: sum((village) => village.scMale),
    scFemale: sum((village) => village.scFemale),
    stMale: sum((village) => village.stMale),
    stFemale: sum((village) => village.stFemale),
    male: null,
    female: null,
    urban: villages.filter((village) => village.urban).reduce((total, village) => total + village.population, 0),
    rural: villages.filter((village) => !village.urban).reduce((total, village) => total + village.population, 0),
    muslim: null,
    electors: null,
    votesPolled: null,
    turnoutPct: null,
    boothElectors: null,
    boothCount: 0,
    boothCoveredMandals: 0,
    mandalCount: new Set(villages.map((village) => village.mandalId)).size,
    villageCount: villages.length,
  })
}

export function aggregateConstituency(constituency: Constituency): Aggregate {
  return finished({
    population: constituency.population,
    sc: constituency.sc,
    st: constituency.st,
    scSt: constituency.scSt,
    scMale: constituency.scMale,
    scFemale: constituency.scFemale,
    stMale: constituency.stMale,
    stFemale: constituency.stFemale,
    male: constituency.male,
    female: constituency.female,
    urban: constituency.urban,
    rural: constituency.rural,
    muslim: constituency.muslim,
    electors: constituency.electors2023,
    votesPolled: constituency.votesPolled2023,
    turnoutPct: constituency.turnoutPct2023,
    boothElectors: constituency.boothElectors,
    boothCount: constituency.boothCount,
    boothCoveredMandals: constituency.boothMandalsCovered,
    mandalCount: constituency.mandalCount,
    villageCount: 0,
  })
}

export function aggregateDistrict(district: District): Aggregate {
  return finished({
    population: district.population,
    sc: district.sc,
    st: district.st,
    scSt: district.scSt,
    scMale: district.scMale,
    scFemale: district.scFemale,
    stMale: district.stMale,
    stFemale: district.stFemale,
    male: district.male,
    female: district.female,
    urban: district.urban,
    rural: district.rural,
    muslim: district.muslim,
    electors: district.electors2023,
    votesPolled: district.votesPolled2023,
    turnoutPct: district.turnoutPct2023,
    boothElectors: district.boothElectors,
    boothCount: district.boothCount,
    boothCoveredMandals: district.boothCoverageMandals,
    mandalCount: district.mandalCount,
    villageCount: 0,
  })
}
