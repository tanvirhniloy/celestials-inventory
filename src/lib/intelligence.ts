export interface IntelligenceInventoryItem {
  productId: string;
  sku: string;
  productName: string;
  storeId: string;
  storeName: string;
  availableQty: number;
  reservedQty: number;
  incomingQty: number;
  damagedQty: number;
  reorderLevel: number;
  minStock: number;
  maxStock: number;
  purchasePrice: number;
  preferredSupplierId: string | null;
  supplierLeadTimeDays: number;
}

export interface MovementRecord {
  id: string;
  productId: string;
  storeId: string;
  movementType: string;
  qtyIn: number;
  qtyOut: number;
  previousBalance: number;
  newBalance: number;
  reason: string | null;
  createdAt: string;
}

export interface StockoutPrediction {
  productId: string;
  sku: string;
  productName: string;
  storeName: string;
  currentStock: number;
  reservedStock: number;
  avgDailySales: number;
  estimatedDaysRemaining: number | null;
  riskLevel: "critical" | "high" | "moderate" | "low" | "insufficient_data";
  recommendedAction: string;
}

export interface ReorderRecommendation {
  productId: string;
  sku: string;
  productName: string;
  storeId: string;
  storeName: string;
  supplierId: string | null;
  currentStock: number;
  incomingStock: number;
  reservedStock: number;
  avgDailyDemand: number;
  leadTimeDays: number;
  safetyStock: number;
  recommendedOrderQty: number;
  estimatedCost: number;
}

export interface DeadStockEntry {
  productId: string;
  sku: string;
  productName: string;
  storeName: string;
  availableQty: number;
  lastSaleDate: string | null;
  daysWithoutSales: number;
  inventoryValue: number;
  suggestedAction: string;
}

export interface UnusualMovementAlert {
  movementId: string;
  productName: string;
  storeName: string;
  movementType: string;
  qtyChange: number;
  reason: string;
  createdAt: string;
  flagReason: string;
}

export interface StoreHealthScore {
  storeId: string;
  storeName: string;
  score: number;
  lowStockCount: number;
  overstockCount: number;
  deadStockCount: number;
  availabilityRatio: number;
  movementAccuracyRatio: number;
  explanation: string;
}

export function computeStockIntelligence(params: {
  inventory: IntelligenceInventoryItem[];
  movements: MovementRecord[];
  deadStockThresholdDays: number;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const windowDays = 30;
  const windowStart = new Date(now.getTime() - windowDays * 86400000);

  const salesByProductStore = new Map<string, number>();
  const lastSaleByProductStore = new Map<string, Date>();
  const adjustmentsByProductStore = new Map<string, number>();
  const unusualMovements: UnusualMovementAlert[] = [];

  const invLookup = new Map<string, IntelligenceInventoryItem>();
  for (const row of params.inventory) {
    invLookup.set(`${row.productId}:${row.storeId}`, row);
  }

  for (const m of params.movements) {
    const key = `${m.productId}:${m.storeId}`;
    const created = new Date(m.createdAt);
    const inv = invLookup.get(key);

    if (m.movementType === "sales_issued") {
      if (created >= windowStart) {
        salesByProductStore.set(key, (salesByProductStore.get(key) ?? 0) + m.qtyOut);
      }
      const prev = lastSaleByProductStore.get(key);
      if (!prev || created > prev) {
        lastSaleByProductStore.set(key, created);
      }
    }

    if (m.movementType === "stock_adjustment" && created >= windowStart) {
      adjustmentsByProductStore.set(key, (adjustmentsByProductStore.get(key) ?? 0) + 1);
    }

    const delta = Math.max(m.qtyIn, m.qtyOut);
    if (
      (m.movementType === "stock_adjustment" && delta >= 25) ||
      (m.previousBalance > 0 && delta / m.previousBalance >= 0.5 && delta >= 10) ||
      m.movementType === "sales_return"
    ) {
      unusualMovements.push({
        movementId: m.id,
        productName: inv?.productName ?? "Unknown Product",
        storeName: inv?.storeName ?? "Unknown Store",
        movementType: m.movementType,
        qtyChange: m.qtyIn > 0 ? m.qtyIn : -m.qtyOut,
        reason: m.reason || "No reason logged",
        createdAt: m.createdAt,
        flagReason:
          m.movementType === "sales_return"
            ? "Unexpected customer return logged"
            : "Large stock variance (>=50% or >=25 units)",
      });
    }
  }

  for (const [key, count] of adjustmentsByProductStore.entries()) {
    if (count >= 3) {
      const inv = invLookup.get(key);
      if (inv) {
        unusualMovements.push({
          movementId: `repeat-${key}`,
          productName: inv.productName,
          storeName: inv.storeName,
          movementType: "repeated_adjustment",
          qtyChange: count,
          reason: `${count} adjustments in last 30 days`,
          createdAt: now.toISOString(),
          flagReason: "Repeated stock adjustments detected",
        });
      }
    }
  }

  const hasHistoricalSales = salesByProductStore.size > 0;

  const stockoutPredictions: StockoutPrediction[] = [];
  const reorderRecommendations: ReorderRecommendation[] = [];
  const deadStock: DeadStockEntry[] = [];

  for (const item of params.inventory) {
    const key = `${item.productId}:${item.storeId}`;
    const sold30d = salesByProductStore.get(key) ?? 0;
    const avgDailySales = Math.round((sold30d / windowDays) * 100) / 100;
    const effectiveAvail = Math.max(item.availableQty, 0);

    if (sold30d === 0) {
      stockoutPredictions.push({
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        storeName: item.storeName,
        currentStock: item.availableQty,
        reservedStock: item.reservedQty,
        avgDailySales: 0,
        estimatedDaysRemaining: null,
        riskLevel: "insufficient_data",
        recommendedAction: "Insufficient 30-day sales history to forecast run-out date",
      });
    } else {
      const daysRemaining = Math.floor(effectiveAvail / avgDailySales);
      const riskLevel =
        daysRemaining <= 3
          ? "critical"
          : daysRemaining <= 7
            ? "high"
            : daysRemaining <= 14
              ? "moderate"
              : "low";

      stockoutPredictions.push({
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        storeName: item.storeName,
        currentStock: item.availableQty,
        reservedStock: item.reservedQty,
        avgDailySales,
        estimatedDaysRemaining: daysRemaining,
        riskLevel,
        recommendedAction:
          riskLevel === "critical" || riskLevel === "high"
            ? `Order replenishment immediately (${item.supplierLeadTimeDays}d supplier lead time)`
            : "Monitor demand velocity",
      });

      const leadDemand = avgDailySales * item.supplierLeadTimeDays;
      const targetLevel = Math.ceil(leadDemand + item.minStock + avgDailySales * 7);
      const netPosition = item.availableQty + item.incomingQty - item.reservedQty;
      if (netPosition < targetLevel || item.availableQty <= item.reorderLevel) {
        const recommendedQty = Math.max(targetLevel - netPosition, item.reorderLevel);
        reorderRecommendations.push({
          productId: item.productId,
          sku: item.sku,
          productName: item.productName,
          storeId: item.storeId,
          storeName: item.storeName,
          supplierId: item.preferredSupplierId,
          currentStock: item.availableQty,
          incomingStock: item.incomingQty,
          reservedStock: item.reservedQty,
          avgDailyDemand: avgDailySales,
          leadTimeDays: item.supplierLeadTimeDays,
          safetyStock: item.minStock,
          recommendedOrderQty: recommendedQty,
          estimatedCost: Math.round(recommendedQty * item.purchasePrice * 100) / 100,
        });
      }
    }

    const lastSale = lastSaleByProductStore.get(key);
    const daysWithoutSales = lastSale
      ? Math.floor((now.getTime() - lastSale.getTime()) / 86400000)
      : params.deadStockThresholdDays + 1;

    if (item.availableQty > 0 && daysWithoutSales >= params.deadStockThresholdDays) {
      deadStock.push({
        productId: item.productId,
        sku: item.sku,
        productName: item.productName,
        storeName: item.storeName,
        availableQty: item.availableQty,
        lastSaleDate: lastSale ? lastSale.toISOString() : null,
        daysWithoutSales,
        inventoryValue: Math.round(item.availableQty * item.purchasePrice * 100) / 100,
        suggestedAction:
          "Consider markdown promotion or inter-store transfer to higher-velocity location",
      });
    }
  }

  // Store-level Inventory Health Score
  const byStore = new Map<string, IntelligenceInventoryItem[]>();
  for (const item of params.inventory) {
    const arr = byStore.get(item.storeId) ?? [];
    arr.push(item);
    byStore.set(item.storeId, arr);
  }

  const storeHealthScores: StoreHealthScore[] = [];
  for (const [storeId, items] of byStore.entries()) {
    const total = items.length || 1;
    const lowCount = items.filter((i) => i.availableQty <= i.reorderLevel).length;
    const overCount = items.filter(
      (i) => i.maxStock > 0 && i.availableQty > i.maxStock
    ).length;
    const inStockCount = items.filter((i) => i.availableQty > 0).length;
    const storeDeadCount = deadStock.filter(
      (d) => d.storeName === items[0].storeName
    ).length;

    const storeMovements = params.movements.filter((m) => m.storeId === storeId);
    const adjCount = storeMovements.filter(
      (m) => m.movementType === "stock_adjustment" || m.movementType === "damaged_stock"
    ).length;

    const availabilityRatio = inStockCount / total;
    const movementAccuracyRatio =
      storeMovements.length > 0
        ? Math.max(0, 1 - adjCount / storeMovements.length)
        : 1;

    const penaltyLow = (lowCount / total) * 35;
    const penaltyOver = (overCount / total) * 15;
    const penaltyDead = (storeDeadCount / total) * 20;
    const accuracyBonus = movementAccuracyRatio * 30;
    const availabilityPoints = availabilityRatio * 70;

    const rawScore = Math.max(
      0,
      Math.min(100, Math.round(availabilityPoints + accuracyBonus - penaltyLow - penaltyOver - penaltyDead))
    );

    storeHealthScores.push({
      storeId,
      storeName: items[0].storeName,
      score: rawScore,
      lowStockCount: lowCount,
      overstockCount: overCount,
      deadStockCount: storeDeadCount,
      availabilityRatio: Math.round(availabilityRatio * 100),
      movementAccuracyRatio: Math.round(movementAccuracyRatio * 100),
      explanation: `Calculated from ${Math.round(availabilityRatio * 100)}% SKU availability, ${Math.round(movementAccuracyRatio * 100)}% movement accuracy, minus penalties for ${lowCount} low-stock, ${overCount} overstock, and ${storeDeadCount} dead-stock items.`,
    });
  }

  return {
    hasHistoricalSales,
    stockoutPredictions,
    reorderRecommendations,
    deadStock,
    unusualMovements,
    storeHealthScores,
  };
}
