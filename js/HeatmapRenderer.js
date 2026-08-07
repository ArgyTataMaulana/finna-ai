/**
 * FINNA.AI - HeatmapRenderer (Responsive Dynamic Heatmap Grid for Mobile & Desktop)
 * Version: 2.0.0
 */

export class HeatmapRenderer {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
  }

  render(transactions, dailyBudgetTarget = 150000) {
    if (!this.container) return;

    this.container.innerHTML = '';

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const totalDays = new Date(year, month + 1, 0).getDate();

    // Map daily expenses for the current month
    const dailyExpenses = {};
    for (let d = 1; d <= totalDays; d++) {
      dailyExpenses[d] = 0;
    }

    transactions.forEach(tx => {
      if (tx.Tipe === 'out' && tx.Tanggal) {
        const txDate = new Date(tx.Tanggal);
        if (txDate.getFullYear() === year && txDate.getMonth() === month) {
          const dayNum = txDate.getDate();
          dailyExpenses[dayNum] = (dailyExpenses[dayNum] || 0) + (Number(tx.Nominal) || 0);
        }
      }
    });

    const grid = document.createElement('div');
    grid.className = 'heatmap-grid';

    for (let day = 1; day <= totalDays; day++) {
      const amount = dailyExpenses[day];
      const level = this.calculateIntensity(amount, dailyBudgetTarget);

      const cell = document.createElement('div');
      cell.className = `heatmap-cell level-${level}`;
      cell.setAttribute('title', `Tgl ${day}: Rp ${amount.toLocaleString('id-ID')}`);

      const dayLabel = document.createElement('span');
      dayLabel.className = 'cell-day';
      dayLabel.textContent = day;

      cell.appendChild(dayLabel);
      grid.appendChild(cell);
    }

    this.container.appendChild(grid);
  }

  calculateIntensity(amount, dailyTarget) {
    if (amount <= 0) return 0; // Level 0: Netral
    if (amount < dailyTarget * 0.5) return 1; // Level 1: Low
    if (amount <= dailyTarget) return 2; // Level 2: Target
    if (amount <= dailyTarget * 1.5) return 3; // Level 3: Warning
    return 4; // Level 4: Overbudget
  }
}
