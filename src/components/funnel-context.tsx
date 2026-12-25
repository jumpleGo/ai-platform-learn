'use client';
import { createContext, useContext } from 'react';

// Прямая воронка: посетителю без покупки до тарифов не показываем ничего, что уводит
// со страницы. Есть ли покупка, знает серверный лейаут; без него считаем, что её нет.
const StudentContext = createContext(false);

export function StudentProvider({ value, children }: { value: boolean; children: React.ReactNode }) {
  return <StudentContext.Provider value={value}>{children}</StudentContext.Provider>;
}

export function useIsStudent(): boolean {
  return useContext(StudentContext);
}

// Ученику с действующей подпиской — прежний вид страницы
export function StudentOnly({ children }: { children: React.ReactNode }) {
  return useIsStudent() ? children : null;
}

export function GuestOnly({ children }: { children: React.ReactNode }) {
  return useIsStudent() ? null : children;
}
