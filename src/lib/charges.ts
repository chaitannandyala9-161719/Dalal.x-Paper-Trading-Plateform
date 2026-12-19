export type EquityProductType = 'CNC' | 'MIS';
export type EquityOrderType = 'MARKET' | 'LIMIT' | 'SL' | 'SL-M';

export interface ChargesBreakdown {
  turnover: number;
  brokerage: number;
  stt: number;
  exchangeTxnCharge: number;
  sebiCharge: number;
  stampDuty: number;
  gst: number;
  totalCharges: number;
  netPayableOrReceivable: number;
  breakevenDeltaPerUnit: number;
}

/**
 * Estimates realistic Indian equity / options brokerage & statutory charges
 * modeled after standard discount-broker schedules (educational simulation).
 */
export function calculateEquityCharges(params: {
  side: 'BUY' | 'SELL';
  productType: EquityProductType;
  quantity: number;
  price: number;
}): ChargesBreakdown {
  const qty = Math.max(0, params.quantity);
  const price = Math.max(0, params.price);
  const turnover = Number((qty * price).toFixed(2));

  if (turnover <= 0) {
    return {
      turnover: 0,
      brokerage: 0,
      stt: 0,
      exchangeTxnCharge: 0,
      sebiCharge: 0,
      stampDuty: 0,
      gst: 0,
      totalCharges: 0,
      netPayableOrReceivable: 0,
      breakevenDeltaPerUnit: 0,
    };
  }

  // Delivery (CNC): ₹0 brokerage; Intraday (MIS): min(₹20, 0.03% of turnover)
  const brokerage =
    params.productType === 'CNC'
      ? 0
      : Number(Math.min(20, turnover * 0.0003).toFixed(2));

  // STT: CNC 0.1% both sides; MIS 0.025% sell side only
  const stt =
    params.productType === 'CNC'
      ? Number((turnover * 0.001).toFixed(2))
      : params.side === 'SELL'
        ? Number((turnover * 0.00025).toFixed(2))
        : 0;

  // NSE txn charge ~0.00307%
  const exchangeTxnCharge = Number((turnover * 0.0000307).toFixed(2));
  // SEBI turnover fee: ₹10 per crore (0.0001%)
  const sebiCharge = Number((turnover * 0.000001).toFixed(2));
  // Stamp duty (buy side only): CNC 0.015%, MIS 0.003%
  const stampDuty =
    params.side === 'BUY'
      ? Number(
          (turnover * (params.productType === 'CNC' ? 0.00015 : 0.00003)).toFixed(2),
        )
      : 0;

  // 18% GST on brokerage + exchange txn + SEBI charges
  const gst = Number(((brokerage + exchangeTxnCharge + sebiCharge) * 0.18).toFixed(2));

  const totalCharges = Number(
    (brokerage + stt + exchangeTxnCharge + sebiCharge + stampDuty + gst).toFixed(2),
  );

  const netPayableOrReceivable =
    params.side === 'BUY'
      ? Number((turnover + totalCharges).toFixed(2))
      : Number((turnover - totalCharges).toFixed(2));

  const breakevenDeltaPerUnit = qty > 0 ? Number((totalCharges / qty).toFixed(2)) : 0;

  return {
    turnover,
    brokerage,
    stt,
    exchangeTxnCharge,
    sebiCharge,
    stampDuty,
    gst,
    totalCharges,
    netPayableOrReceivable,
    breakevenDeltaPerUnit,
  };
}

export function calculateOptionCharges(params: {
  side: 'BUY' | 'SELL';
  quantity: number;
  premium: number;
}): ChargesBreakdown {
  const turnover = Number((Math.max(0, params.quantity) * Math.max(0, params.premium)).toFixed(2));
  if (turnover <= 0) {
    return {
      turnover: 0,
      brokerage: 0,
      stt: 0,
      exchangeTxnCharge: 0,
      sebiCharge: 0,
      stampDuty: 0,
      gst: 0,
      totalCharges: 0,
      netPayableOrReceivable: 0,
      breakevenDeltaPerUnit: 0,
    };
  }
  const brokerage = 20;
  const stt = params.side === 'SELL' ? Number((turnover * 0.001).toFixed(2)) : 0;
  const exchangeTxnCharge = Number((turnover * 0.0003503).toFixed(2));
  const sebiCharge = Number((turnover * 0.000001).toFixed(2));
  const stampDuty = params.side === 'BUY' ? Number((turnover * 0.00003).toFixed(2)) : 0;
  const gst = Number(((brokerage + exchangeTxnCharge + sebiCharge) * 0.18).toFixed(2));
  const totalCharges = Number(
    (brokerage + stt + exchangeTxnCharge + sebiCharge + stampDuty + gst).toFixed(2),
  );
  return {
    turnover,
    brokerage,
    stt,
    exchangeTxnCharge,
    sebiCharge,
    stampDuty,
    gst,
    totalCharges,
    netPayableOrReceivable:
      params.side === 'BUY'
        ? Number((turnover + totalCharges).toFixed(2))
        : Number((turnover - totalCharges).toFixed(2)),
    breakevenDeltaPerUnit:
      params.quantity > 0 ? Number((totalCharges / params.quantity).toFixed(2)) : 0,
  };
}
