import './style.css';
import { db } from './firebase.js';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, setDoc } from 'firebase/firestore';

// State
let entries = [];
let activePunch = JSON.parse(localStorage.getItem('timeTrackerPunch')) || null;

// DOM Elements
const form = document.getElementById('entry-form');
const dateInput = document.getElementById('date');
const startTimeInput = document.getElementById('start-time');
const endTimeInput = document.getElementById('end-time');
const descriptionInput = document.getElementById('description');
const rateInput = document.getElementById('rate');

const punchBtn = document.getElementById('punch-btn');
const punchStatus = document.getElementById('punch-status');
const punchDesc = document.getElementById('punch-description');

const historyList = document.getElementById('history-list');
const statHours = document.getElementById('stat-hours');
const statGross = document.getElementById('stat-gross');
const statNet = document.getElementById('stat-net');
const statUnpaid = document.getElementById('stat-unpaid');

const federalTaxInput = document.getElementById('federal-tax');
const stateTaxInput = document.getElementById('state-tax');

// Initialize Defaults
const today = new Date().toISOString().split('T')[0];
dateInput.value = today;

// Helpers
const calculateHours = (start, end) => {
  const [startHr, startMin] = start.split(':').map(Number);
  const [endHr, endMin] = end.split(':').map(Number);
  
  let totalMins = (endHr * 60 + endMin) - (startHr * 60 + startMin);
  if (totalMins < 0) totalMins += 24 * 60; // handle overnight
  
  return totalMins / 60;
};

const formatCurrency = (amount) => {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
};

const formatDate = (dateString) => {
  const options = { month: 'short', day: 'numeric', year: 'numeric' };
  // Add timezone offset trick to avoid shifting days
  const [y, m, d] = dateString.split('-');
  return new Date(y, m - 1, d).toLocaleDateString('en-US', options);
};

const generateId = () => Math.random().toString(36).substr(2, 9);

const displayCurrentWorkWeek = () => {
  const weekDisplay = document.getElementById('week-display');
  if (!weekDisplay) return;

  const now = new Date();
  const day = now.getDay();
  // Monday is start of week -> Sunday is 0, so if Sunday, diff is -6
  const diffToMonday = day === 0 ? -6 : 1 - day;
  
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  
  const options = { month: 'short', day: 'numeric' };
  const strMonday = monday.toLocaleDateString('en-US', options);
  const strSunday = sunday.toLocaleDateString('en-US', options);
  
  weekDisplay.textContent = `Current Work Week: Mon, ${strMonday} - Sun, ${strSunday}`;
};

// Tax Preferences
let taxPrefs = JSON.parse(localStorage.getItem('timeTrackerTaxPrefs')) || {
  federal: 10.0,
  state: 5.0
};
if (federalTaxInput && stateTaxInput) {
  federalTaxInput.value = taxPrefs.federal;
  stateTaxInput.value = taxPrefs.state;

  const saveTaxPrefs = () => {
    taxPrefs = {
      federal: parseFloat(federalTaxInput.value) || 0,
      state: parseFloat(stateTaxInput.value) || 0
    };
    localStorage.setItem('timeTrackerTaxPrefs', JSON.stringify(taxPrefs));
  };
  federalTaxInput.addEventListener('change', saveTaxPrefs);
  stateTaxInput.addEventListener('change', saveTaxPrefs);
}

const calculateTaxes = (gross) => {
  const ssNum = gross * 0.062;
  const medNum = gross * 0.0145;
  const fedNum = gross * (taxPrefs.federal / 100);
  const stateNum = gross * (taxPrefs.state / 100);
  const totalTax = ssNum + medNum + fedNum + stateNum;
  return {
    ss: ssNum,
    med: medNum,
    fed: fedNum,
    state: stateNum,
    totalTax,
    netPay: gross - totalTax
  };
};

// Core Logic
const updateDashboard = () => {
  let totalHours = 0;
  let totalGross = 0;
  let totalNet = 0;
  let totalUnpaidGross = 0;

  entries.forEach(entry => {
    totalHours += entry.hours;
    totalGross += entry.total;
    const net = entry.netPay !== undefined ? entry.netPay : entry.total;
    totalNet += net;
    
    if (!entry.paid) {
      totalUnpaidGross += entry.total;
    }
  });

  statHours.textContent = totalHours.toFixed(2);
  if (statGross) statGross.textContent = formatCurrency(totalGross);
  if (statNet) statNet.textContent = formatCurrency(totalNet);
  statUnpaid.textContent = formatCurrency(totalUnpaidGross);
};

const renderHistory = () => {
  historyList.innerHTML = '';
  
  if (entries.length === 0) {
    historyList.innerHTML = '<div class="empty-state">No entries yet. Start logging your work!</div>';
    return;
  }

  // Sort by date newest first
  const sortedEntries = [...entries].sort((a, b) => new Date(b.date) - new Date(a.date));

  sortedEntries.forEach(entry => {
    const el = document.createElement('div');
    el.className = 'history-item';
    
    const net = entry.netPay !== undefined ? entry.netPay : entry.total;
    const hasTaxes = !!entry.taxes;
    
    let taxHtml = '';
    if (hasTaxes) {
      taxHtml = `
      <div class="tax-breakdown">
        Gross: <strong>${formatCurrency(entry.total)}</strong><br>
        FICA (SS&Med): -${formatCurrency(entry.taxes.ss + entry.taxes.med)}<br>
        Fed/State Tax: -${formatCurrency(entry.taxes.fed + entry.taxes.state)}
      </div>`;
    }

    el.innerHTML = `
      <div class="item-details">
        <h4>${entry.description}</h4>
        <div class="item-meta">
          ${formatDate(entry.date)} &bull; ${entry.startTime} - ${entry.endTime} (${entry.hours.toFixed(2)}h)
          <br>
          <span style="opacity: 0.6; font-size: 0.75rem;">@ ${formatCurrency(entry.rate)}/hr</span>
        </div>
        ${taxHtml}
      </div>
      <div class="item-amounts">
        <div class="item-total" title="Net Pay">${formatCurrency(net)}</div>
        ${hasTaxes ? `<div class="item-gross" title="Gross Pay">${formatCurrency(entry.total)}</div>` : ''}
        <div class="badge ${entry.paid ? 'paid' : 'unpaid'}" data-id="${entry.id}" style="margin-top:0.4rem;">
          ${entry.paid ? 'Paid' : 'Unpaid'}
        </div>
      </div>
    `;
    
    // Toggle paid status
    const badge = el.querySelector('.badge');
    badge.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePaidStatus(entry.id);
    });

    el.addEventListener('click', () => {
      openModal(entry.id);
    });

    historyList.appendChild(el);
  });
};

const togglePaidStatus = async (id) => {
  const entryIndex = entries.findIndex(e => e.id === id);
  if (entryIndex !== -1) {
    try {
      await updateDoc(doc(db, 'entries', id), { paid: !entries[entryIndex].paid });
    } catch(err) {}
  }
};

// Form Submission
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const date = dateInput.value;
  const startTime = startTimeInput.value;
  const endTime = endTimeInput.value;
  const description = descriptionInput.value;
  const rate = parseFloat(rateInput.value);

  const hours = calculateHours(startTime, endTime);
  const total = hours * rate;
  const taxSummary = calculateTaxes(total);

  const newEntry = {
    date,
    startTime,
    endTime,
    description,
    rate,
    hours,
    total,
    taxes: taxSummary,
    netPay: taxSummary.netPay,
    paid: false,
    createdAt: new Date().toISOString()
  };

  try {
    await addDoc(collection(db, 'entries'), newEntry);
  } catch(err) {
    console.error(err);
  }
  
  descriptionInput.value = '';
  startTimeInput.value = '';
  endTimeInput.value = '';
});

// Collapsible Manual Entry
const manualEntryHeader = document.getElementById('manual-entry-header');
const manualEntryContent = document.getElementById('manual-entry-content');
const manualEntryIcon = document.getElementById('manual-entry-icon');

if (manualEntryHeader && manualEntryContent && manualEntryIcon) {
  manualEntryHeader.addEventListener('click', () => {
    manualEntryContent.classList.toggle('collapsed');
    if (manualEntryContent.classList.contains('collapsed')) {
      manualEntryIcon.style.transform = 'rotate(-90deg)';
    } else {
      manualEntryIcon.style.transform = 'rotate(0deg)';
    }
  });
}

// Initial Render via Firebase
const initFirebase = () => {
  let legacyEntries = JSON.parse(localStorage.getItem('timeTrackerEntries'));
  if (legacyEntries && legacyEntries.length > 0) {
    legacyEntries.forEach(async (entry) => {
      const { id, ...data } = entry;
      try {
        await setDoc(doc(db, 'entries', id), data);
      } catch(e) {}
    });
    localStorage.removeItem('timeTrackerEntries');
  }

  onSnapshot(collection(db, 'entries'), (snapshot) => {
    entries = [];
    snapshot.forEach((docSnap) => {
      entries.push({ id: docSnap.id, ...docSnap.data() });
    });
    
    updateDashboard();
    renderHistory();
    if (typeof window.renderWeeklyHistory === 'function') {
      window.renderWeeklyHistory();
    }
  });
};

initFirebase();
displayCurrentWorkWeek();

// Punch Logic
const padZero = (num) => num.toString().padStart(2, '0');
const formatTimeHHMM = (dateObj) => `${padZero(dateObj.getHours())}:${padZero(dateObj.getMinutes())}`;

const updatePunchUI = () => {
  if (activePunch) {
    punchBtn.textContent = 'Punch Out';
    punchBtn.classList.add('punch-out');
    punchDesc.value = activePunch.description || '';
    punchDesc.disabled = true;
    const startTime = new Date(activePunch.startTime);
    punchStatus.textContent = `Punched in since ${startTime.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
  } else {
    punchBtn.textContent = 'Punch In';
    punchBtn.classList.remove('punch-out');
    punchDesc.value = '';
    punchDesc.disabled = false;
    punchStatus.textContent = 'Ready to start working';
  }
};

punchBtn.addEventListener('click', async () => {
  if (activePunch) {
    // Punching out
    const endTime = new Date();
    const startTime = new Date(activePunch.startTime);
    
    // Calculate total hours
    const diffMs = endTime - startTime;
    let hours = diffMs / (1000 * 60 * 60);
    
    if (hours < 0) hours = 0;
    
    const rate = parseFloat(rateInput.value) || 50;
    const total = hours * rate;
    const taxSummary = calculateTaxes(total);
    
    const newEntry = {
      date: startTime.toISOString().split('T')[0],
      startTime: formatTimeHHMM(startTime),
      endTime: formatTimeHHMM(endTime),
      description: activePunch.description || 'Punched Session',
      rate,
      hours,
      total,
      taxes: taxSummary,
      netPay: taxSummary.netPay,
      paid: false,
      createdAt: new Date().toISOString()
    };
    
    try {
      await addDoc(collection(db, 'entries'), newEntry);
    } catch(e) {
      console.error(e);
    }
    
    activePunch = null;
    localStorage.removeItem('timeTrackerPunch');
    updatePunchUI();
  } else {
    // Punching in
    activePunch = {
      startTime: new Date().toISOString(),
      description: punchDesc.value.trim()
    };
    localStorage.setItem('timeTrackerPunch', JSON.stringify(activePunch));
    updatePunchUI();
  }
});

updatePunchUI();

// ----------------------------------------------------
// Modal Logic
// ----------------------------------------------------
const modal = document.getElementById('entry-modal');
const modalViewMode = document.getElementById('modal-view-mode');
const modalEditMode = document.getElementById('modal-edit-mode');

// Buttons
const btnCloseModal = document.getElementById('btn-close-modal');
const btnEditEntry = document.getElementById('btn-edit-entry');
const btnDeleteEntry = document.getElementById('btn-delete-entry');
const btnCancelEdit = document.getElementById('btn-cancel-edit');
const editEntryForm = document.getElementById('edit-entry-form');

let currentActiveEntryId = null;

// Adding explicit openModal to window so it can be called if needed globally, but mostly internal.
window.openModal = (id) => {
  const entry = entries.find(e => e.id === id);
  if (!entry) return;
  
  currentActiveEntryId = id;
  
  // Populate View Mode
  document.getElementById('modal-date').textContent = formatDate(entry.date);
  document.getElementById('modal-time').textContent = `${entry.startTime} - ${entry.endTime}`;
  document.getElementById('modal-hours').textContent = entry.hours.toFixed(2);
  document.getElementById('modal-rate').textContent = formatCurrency(entry.rate);
  document.getElementById('modal-gross').textContent = formatCurrency(entry.total);
  document.getElementById('modal-net').textContent = formatCurrency(entry.netPay !== undefined ? entry.netPay : entry.total);
  
  if (entry.taxes) {
    document.getElementById('modal-taxes').innerHTML = `
      <div style="font-size: 0.8rem; color: var(--text-muted); background: rgba(0,0,0,0.2); padding: 0.75rem; border-radius: 0.5rem;">
        <div style="display:flex; justify-content:space-between; margin-bottom:0.25rem;"><span>FICA (SS & Medicare):</span> <span>-${formatCurrency(entry.taxes.ss + entry.taxes.med)}</span></div>
        <div style="display:flex; justify-content:space-between; margin-bottom:0.25rem;"><span>Federal Tax:</span> <span>-${formatCurrency(entry.taxes.fed)}</span></div>
        <div style="display:flex; justify-content:space-between;"><span>State Tax:</span> <span>-${formatCurrency(entry.taxes.state)}</span></div>
      </div>
    `;
  } else {
    document.getElementById('modal-taxes').innerHTML = '';
  }

  // Populate Edit Mode Form
  document.getElementById('edit-id').value = entry.id;
  document.getElementById('edit-date').value = entry.date;
  document.getElementById('edit-start-time').value = entry.startTime;
  document.getElementById('edit-end-time').value = entry.endTime;
  document.getElementById('edit-rate').value = entry.rate;
  document.getElementById('edit-description').value = entry.description;

  // Set default view state
  modalViewMode.style.display = 'block';
  modalEditMode.style.display = 'none';
  btnEditEntry.style.display = 'flex';
  
  modal.showModal();
};

const closeModal = () => {
  modal.close();
  currentActiveEntryId = null;
};

btnCloseModal.addEventListener('click', closeModal);
modal.addEventListener('click', (e) => {
  const rect = modal.getBoundingClientRect();
  const isInDialog = rect.top <= e.clientY && e.clientY <= rect.top + rect.height &&
                     rect.left <= e.clientX && e.clientX <= rect.left + rect.width;
  if (!isInDialog) {
    closeModal();
  }
});

btnEditEntry.addEventListener('click', () => {
  modalViewMode.style.display = 'none';
  modalEditMode.style.display = 'block';
  btnEditEntry.style.display = 'none'; // hide edit button while editing
});

btnCancelEdit.addEventListener('click', () => {
  modalViewMode.style.display = 'block';
  modalEditMode.style.display = 'none';
  btnEditEntry.style.display = 'flex';
});

let confirmDeleteTimeout;
btnDeleteEntry.addEventListener('click', async () => {
  if (!currentActiveEntryId) return;
  
  if (btnDeleteEntry.classList.contains('confirm-mode')) {
    try {
      await deleteDoc(doc(db, 'entries', currentActiveEntryId));
      closeModal();
    } catch(err) {
      console.error(err);
    }
    
    // Reset
    btnDeleteEntry.classList.remove('confirm-mode');
    clearTimeout(confirmDeleteTimeout);
    btnDeleteEntry.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;
  } else {
    btnDeleteEntry.classList.add('confirm-mode');
    btnDeleteEntry.innerHTML = '<span style="font-size:0.75rem; font-weight:bold;">Sure?</span>';
    confirmDeleteTimeout = setTimeout(() => {
      btnDeleteEntry.classList.remove('confirm-mode');
      btnDeleteEntry.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;
    }, 3000);
  }
});

editEntryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  if (!currentActiveEntryId) return;

  const date = document.getElementById('edit-date').value;
  const startTime = document.getElementById('edit-start-time').value;
  const endTime = document.getElementById('edit-end-time').value;
  const description = document.getElementById('edit-description').value;
  const rate = parseFloat(document.getElementById('edit-rate').value);

  const hours = calculateHours(startTime, endTime);
  const total = hours * rate;
  const taxSummary = calculateTaxes(total);

  try {
    await updateDoc(doc(db, 'entries', currentActiveEntryId), {
      date,
      startTime,
      endTime,
      description,
      rate,
      hours,
      total,
      taxes: taxSummary,
      netPay: taxSummary.netPay
    });
    closeModal();
  } catch(err) {
    console.error(err);
  }
});

// ----------------------------------------------------
// Weekly History & Tabs Logic
// ----------------------------------------------------
const tabEntries = document.getElementById('tab-entries');
const tabWeeks = document.getElementById('tab-weeks');
const historyListContainer = document.getElementById('history-list');
const weeklyListContainer = document.getElementById('weekly-list');

if (tabEntries && tabWeeks) {
  tabEntries.addEventListener('click', () => {
    tabEntries.classList.add('active');
    tabWeeks.classList.remove('active');
    historyListContainer.style.display = 'flex';
    weeklyListContainer.style.display = 'none';
  });

  tabWeeks.addEventListener('click', () => {
    tabWeeks.classList.add('active');
    tabEntries.classList.remove('active');
    historyListContainer.style.display = 'none';
    weeklyListContainer.style.display = 'flex';
    if (typeof window.renderWeeklyHistory === 'function') window.renderWeeklyHistory();
  });
}

// Helper to get Monday
const getWeekStartStr = (dateString) => {
  const d = new Date(dateString);
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  return monday.toISOString().split('T')[0];
};

window.renderWeeklyHistory = () => {
  if (!weeklyListContainer) return;
  weeklyListContainer.innerHTML = '';
  
  if (entries.length === 0) {
    weeklyListContainer.innerHTML = '<div class="empty-state">No entries yet.</div>';
    return;
  }
  
  const weeks = {};
  
  entries.forEach(entry => {
    const ws = getWeekStartStr(entry.date);
    if (!weeks[ws]) {
      const d = new Date(ws);
      const sund = new Date(d);
      sund.setDate(d.getDate() + 6);
      
      weeks[ws] = {
        weekStartStr: ws,
        weekEndStr: sund.toISOString().split('T')[0],
        totalHours: 0,
        totalGross: 0,
        entries: [],
        days: {}
      };
    }
    
    weeks[ws].entries.push(entry);
    weeks[ws].totalHours += entry.hours;
    weeks[ws].totalGross += entry.total;
    
    if (!weeks[ws].days[entry.date]) {
      weeks[ws].days[entry.date] = 0;
    }
    weeks[ws].days[entry.date] += entry.hours;
  });
  
  const weekKeys = Object.keys(weeks).sort((a,b) => new Date(b) - new Date(a));
  
  weekKeys.forEach(ws => {
    const week = weeks[ws];
    const el = document.createElement('div');
    el.className = 'history-item weekly-item';
    
    const allPaid = week.entries.length > 0 && week.entries.every(e => e.paid);
    
    el.innerHTML = `
      <div class="item-details">
        <h4>Week of ${formatDate(week.weekStartStr)}</h4>
        <div class="item-meta">
          ${formatDate(week.weekStartStr)} - ${formatDate(week.weekEndStr)} &bull; ${week.totalHours.toFixed(2)}h
        </div>
      </div>
      <div class="item-amounts">
        <div class="item-total" title="Weekly Gross">${formatCurrency(week.totalGross)}</div>
        <div class="badge ${allPaid ? 'paid' : 'unpaid'}" style="margin-top:0.4rem;">
          ${allPaid ? 'Paid' : 'Pending'}
        </div>
      </div>
    `;
    
    el.addEventListener('click', () => {
      openWeeklyModal(week);
    });
    
    weeklyListContainer.appendChild(el);
  });
};

const weeklyModal = document.getElementById('weekly-modal');
const btnCloseWeeklyModal = document.getElementById('btn-close-weekly-modal');
const btnMarkWeekPaid = document.getElementById('btn-mark-week-paid');
let currentActiveWeekGroup = null;

const openWeeklyModal = (week) => {
  currentActiveWeekGroup = week;
  
  document.getElementById('weekly-modal-hours').textContent = `${week.totalHours.toFixed(2)}h`;
  document.getElementById('weekly-modal-gross').textContent = formatCurrency(week.totalGross);
  
  const daysContainer = document.getElementById('weekly-modal-days');
  daysContainer.innerHTML = '';
  
  const sortedDays = Object.keys(week.days).sort();
  sortedDays.forEach(dateStr => {
    const d = new Date(dateStr + 'T12:00:00');
    const dayName = d.toLocaleDateString('en-US', { weekday: 'long' });
    const formattedDate = formatDate(dateStr);
    
    daysContainer.innerHTML += `
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span><strong>${dayName}</strong>, ${formattedDate}</span>
        <span style="font-weight:600; color:var(--text-main);">${week.days[dateStr].toFixed(2)}h</span>
      </div>
    `;
  });
  
  const allPaid = week.entries.length > 0 && week.entries.every(e => e.paid);
  
  if (allPaid) {
    btnMarkWeekPaid.textContent = 'Mark Week as Unpaid';
    btnMarkWeekPaid.style.backgroundColor = 'transparent';
    btnMarkWeekPaid.style.color = 'var(--text-main)';
    btnMarkWeekPaid.style.border = '1px solid var(--border)';
    btnMarkWeekPaid.style.boxShadow = 'none';
    btnMarkWeekPaid.style.opacity = '1';
    btnMarkWeekPaid.style.cursor = 'pointer';
    btnMarkWeekPaid.disabled = false;
  } else {
    btnMarkWeekPaid.textContent = 'Mark Week as Paid';
    btnMarkWeekPaid.style.backgroundColor = 'var(--success)';
    btnMarkWeekPaid.style.color = 'white';
    btnMarkWeekPaid.style.border = 'none';
    btnMarkWeekPaid.style.boxShadow = '0 4px 6px -1px rgba(16, 185, 129, 0.2)';
    btnMarkWeekPaid.style.opacity = '1';
    btnMarkWeekPaid.style.cursor = 'pointer';
    btnMarkWeekPaid.disabled = false;
  }
  
  weeklyModal.showModal();
};

const closeWeeklyModal = () => {
  weeklyModal.close();
  currentActiveWeekGroup = null;
};

if (btnCloseWeeklyModal) btnCloseWeeklyModal.addEventListener('click', closeWeeklyModal);
if (weeklyModal) {
  weeklyModal.addEventListener('click', (e) => {
    const rect = weeklyModal.getBoundingClientRect();
    const isInDialog = rect.top <= e.clientY && e.clientY <= rect.top + rect.height &&
                       rect.left <= e.clientX && e.clientX <= rect.left + rect.width;
    if (!isInDialog) {
      closeWeeklyModal();
    }
  });
}

if (btnMarkWeekPaid) {
  btnMarkWeekPaid.addEventListener('click', async () => {
    if (!currentActiveWeekGroup) return;
    
    const isUnmarking = btnMarkWeekPaid.textContent.includes('Unpaid');
    
    let updates = [];
    entries.forEach(entry => {
      if (getWeekStartStr(entry.date) === currentActiveWeekGroup.weekStartStr) {
        if (isUnmarking && entry.paid) {
          updates.push(updateDoc(doc(db, 'entries', entry.id), { paid: false }));
        } else if (!isUnmarking && !entry.paid) {
          updates.push(updateDoc(doc(db, 'entries', entry.id), { paid: true }));
        }
      }
    });
    
    if (updates.length > 0) {
      try {
        await Promise.all(updates);
        closeWeeklyModal();
      } catch(err) {
        console.error(err);
      }
    }
  });
}
