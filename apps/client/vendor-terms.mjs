import {commercialRates} from '../../packages/sim/commercial-rates.mjs';
import {suppliers} from '../../packages/sim/faction-benefits.mjs';
import {exchangePrice} from '../../packages/sim/faction-duty.mjs';

export const signedPoints=value=>value>0?'+'+value:value<0?'−'+Math.abs(value):'0';

export function supplierStanding({faction,points}){
  return (suppliers[faction]?.name??'Local supplier')+' standing '+signedPoints(points);
}

export function marketStandingTerms({points}){
  const {trade}=commercialRates(points);
  if(!trade)return 'Standard buy and sell prices';
  return 'Buy '+signedPoints(-trade)+'% · Sell '+signedPoints(trade)+'% before rounding and price limits';
}

export function hullOffer(pilot,sale){
  const quote=exchangePrice(pilot,sale);
  const neutral=exchangePrice({...pilot,account:{...pilot.account,missionStanding:{}}},sale);
  return {quote,standingDifference:quote-neutral,upgradeSavings:sale.price-neutral};
}
