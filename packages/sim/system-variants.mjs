import {systemStock} from './systems-stock.mjs';
import {qualityGrades} from './hardware-quality.mjs';

export const systemGrades=systemStock.filter(item=>!item.permit).flatMap(item=>qualityGrades(item));
export const systemVariants=systemGrades.filter(item=>item.qualityIndex>0);
