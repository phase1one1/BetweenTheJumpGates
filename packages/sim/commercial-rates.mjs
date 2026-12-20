export function commercialRates(points=0){
  if(points>=90)return {trade:5,service:35};
  if(points>=75)return {trade:4,service:25};
  if(points>=40)return {trade:2,service:15};
  if(points>=15)return {trade:1,service:5};
  if(points<=-30)return {trade:-8,service:-25};
  if(points<=-15)return {trade:-3,service:-10};
  return {trade:0,service:0};
}
