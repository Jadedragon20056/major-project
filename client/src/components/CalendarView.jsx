import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DEFAULT_WORKING_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function CalendarView({
  records = [],
  workingDays = DEFAULT_WORKING_DAYS,
  onDayClick,
  selectedDate
}) {
  const [currentDate, setCurrentDate] = useState(new Date());

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const firstDay = new Date(year, month, 1).getDay(); // 0 is Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));

  // Map records by date string 'YYYY-MM-DD'
  const recordMap = new Map();
  records.forEach(r => {
    recordMap.set(r.date, r);
  });

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const normalizedWorkingDays = workingDays.map(d => d.trim().toLowerCase());

  const days = [];
  // Empty slots for padding
  for (let i = 0; i < firstDay; i++) {
    days.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(d);
  }

  const getDayStatus = (day) => {
    if (!day) return null;
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayOfWeek = DAY_NAMES[new Date(year, month, day).getDay()];
    const isWorkingDay = normalizedWorkingDays.includes(dayOfWeek.toLowerCase());

    const rec = recordMap.get(dateStr);
    if (rec) {
      return {
        type: rec.status, // 'Present', 'Late', 'Half-Day'
        record: rec,
        dateStr
      };
    }

    // Check if in past
    const isPast = dateStr < todayStr;
    if (isPast && isWorkingDay) {
      return {
        type: 'Absent',
        dateStr
      };
    }

    if (!isWorkingDay) {
      return {
        type: 'Weekend',
        dateStr
      };
    }

    return {
      type: 'Upcoming',
      dateStr
    };
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5">
      {/* Month Selector */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <CalendarIcon className="w-5 h-5 text-teal-600" />
          <h4 className="font-bold text-slate-800 text-sm">
            {monthNames[month]} {year}
          </h4>
          {onDayClick && (
            <span className="text-[10px] text-teal-600 bg-teal-50 px-2 py-0.5 rounded-full font-medium">
              Click a date to edit presence
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={prevMonth}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={nextMonth}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Days of week header */}
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-400 mb-2">
        <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-1.5 text-xs">
        {days.map((day, idx) => {
          if (!day) {
            return <div key={`empty-${idx}`} className="h-14 rounded-xl bg-slate-50/50" />;
          }

          const statusInfo = getDayStatus(day);
          const isToday = statusInfo?.dateStr === todayStr;
          const isSelected = selectedDate && statusInfo?.dateStr === selectedDate;

          let badgeColor = 'bg-slate-100 text-slate-500';
          let dotColor = 'bg-slate-300';

          if (statusInfo?.type === 'Overtime') {
            badgeColor = 'bg-purple-50 text-purple-700 border-purple-200';
            dotColor = 'bg-purple-500';
          } else if (statusInfo?.type === 'Present') {
            badgeColor = 'bg-emerald-50 text-emerald-700 border-emerald-200';
            dotColor = 'bg-emerald-500';
          } else if (statusInfo?.type === 'Late') {
            badgeColor = 'bg-amber-50 text-amber-700 border-amber-200';
            dotColor = 'bg-amber-500';
          } else if (statusInfo?.type === 'Half-Day') {
            badgeColor = 'bg-indigo-50 text-indigo-700 border-indigo-200';
            dotColor = 'bg-indigo-500';
          } else if (statusInfo?.type === 'Absent') {
            badgeColor = 'bg-rose-50 text-rose-700 border-rose-200';
            dotColor = 'bg-rose-500';
          } else if (statusInfo?.type === 'Weekend') {
            badgeColor = 'bg-slate-50 text-slate-400';
            dotColor = 'bg-slate-300';
          }

          return (
            <div
              key={`day-${day}`}
              onClick={onDayClick ? () => onDayClick(statusInfo) : undefined}
              className={`
                h-14 p-1 rounded-xl border flex flex-col justify-between transition-all group
                ${badgeColor}
                ${onDayClick ? 'cursor-pointer hover:ring-2 hover:ring-teal-400/70' : ''}
                ${isSelected ? 'ring-2 ring-slate-900 shadow-sm' : isToday ? 'ring-2 ring-teal-500' : 'border-slate-100'}
              `}
              title={
                statusInfo?.record 
                  ? `${statusInfo.type} - In: ${statusInfo.record.check_in || '-'}, Out: ${statusInfo.record.check_out || '-'}` 
                  : statusInfo?.type
              }
            >
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-bold ${isToday ? 'text-teal-600' : 'text-slate-700'}`}>{day}</span>
                <span className={`w-2 h-2 rounded-full ${dotColor}`} />
              </div>

              {statusInfo?.record && (
                <div className="text-[10px] truncate leading-tight font-mono text-slate-600">
                  {statusInfo.record.check_in}
                </div>
              )}
              {!statusInfo?.record && (
                <div className="text-[9px] truncate text-slate-400 font-medium">
                  {statusInfo?.type === 'Weekend' ? 'Off' : statusInfo?.type === 'Absent' ? 'Absent' : ''}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-600">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <span>Present</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
          <span>Late</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          <span>Absent</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
          <span>Holiday / Weekend</span>
        </div>
      </div>
    </div>
  );
}
