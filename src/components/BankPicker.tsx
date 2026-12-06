import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/components/theme';

// Trùng danh sách với web (BankSelect) và server (lib/banks.ts) để luôn tạo được mã VietQR.
export const BANK_NAMES = [
  'Vietcombank', 'Techcombank', 'MB Bank', 'ACB', 'VPBank', 'BIDV', 'VietinBank', 'TPBank', 'Sacombank',
  'Agribank', 'HDBank', 'SHB', 'VIB', 'OCB', 'MSB', 'SCB', 'Eximbank', 'SeABank', 'LPBank', 'Nam A Bank',
  'ABBANK', 'Bac A Bank', 'VietABank', 'PVcomBank', 'NCB', 'Kienlongbank', 'Viet Capital Bank', 'Cake', 'Ubank', 'Timo',
];

export function BankPicker({ value, onChange, label = 'Ngân hàng' }: { value: string; onChange: (v: string) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable style={styles.field} onPress={() => setOpen(true)}>
        <Text style={value ? styles.value : styles.placeholder}>{value || 'Chọn ngân hàng'}</Text>
        <Text style={styles.chevron}>▾</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Chọn ngân hàng</Text>
            <FlatList
              data={BANK_NAMES}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <Pressable
                  style={[styles.option, item === value && styles.optionActive]}
                  onPress={() => {
                    onChange(item);
                    setOpen(false);
                  }}
                >
                  <Text style={[styles.optionText, item === value && styles.optionTextActive]}>{item}</Text>
                </Pressable>
              )}
            />
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  label: { color: colors.ink, fontWeight: '700' },
  field: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { color: colors.ink },
  placeholder: { color: '#A79A90' },
  chevron: { color: colors.muted },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '70%', backgroundColor: colors.paper, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 30 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: colors.ink, marginBottom: 10 },
  option: { paddingVertical: 12, paddingHorizontal: 10, borderRadius: 10 },
  optionActive: { backgroundColor: '#FFDBD0' },
  optionText: { color: colors.ink },
  optionTextActive: { color: colors.terracottaDark, fontWeight: '800' },
});
