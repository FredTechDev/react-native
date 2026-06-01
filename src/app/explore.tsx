import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKahawa, Order, OrderStatus, InventoryItem } from '@/store/kahawaStore';
import { useTheme } from '@/hooks/use-theme';
import { BottomTabInset, Spacing } from '@/constants/theme';

type OpsTab = 'Queue' | 'Inventory & Sales';

export default function OperationsScreen() {
  const { orders, inventory, updateOrderStatus, restockItem } = useKahawa();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isLargeScreen = width > 768;

  // Local state
  const [activeTab, setActiveTab] = useState<OpsTab>('Queue');
  const [restockAmounts, setRestockAmounts] = useState<{ [key: string]: string }>({});

  // Active vs Past Orders
  const activeOrders = orders.filter((o) => o.status !== 'Served' && o.status !== 'Cancelled');
  const pastOrders = orders.filter((o) => o.status === 'Served' || o.status === 'Cancelled');

  // Sales metrics
  const servedOrders = orders.filter((o) => o.status === 'Served');
  const totalRevenue = servedOrders.reduce((sum, o) => sum + o.total, 0);
  const mpesaRevenue = servedOrders.filter((o) => o.paymentMethod === 'M-Pesa').reduce((sum, o) => sum + o.total, 0);
  const cashRevenue = servedOrders.filter((o) => o.paymentMethod === 'Cash').reduce((sum, o) => sum + o.total, 0);
  const cardRevenue = servedOrders.filter((o) => o.paymentMethod === 'Card').reduce((sum, o) => sum + o.total, 0);

  // Status Badge color mapping
  const getStatusStyle = (status: OrderStatus) => {
    switch (status) {
      case 'Pending Payment':
        return { bg: '#FDEDEC', text: '#C0392B' };
      case 'Brewing':
        return { bg: '#FEF9E7', text: '#D4AC0D' };
      case 'Ready':
        return { bg: '#EAF2F8', text: '#2980B9' };
      case 'Served':
        return { bg: '#E8F8F5', text: '#117A65' };
      case 'Cancelled':
        return { bg: '#F2F3F4', text: '#7F8C8D' };
    }
  };

  const handleRestock = (itemId: string) => {
    const amountStr = restockAmounts[itemId];
    const amount = parseFloat(amountStr);
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid positive number to restock.');
      return;
    }
    restockItem(itemId, amount);
    setRestockAmounts((prev) => ({ ...prev, [itemId]: '' }));
    alert(`Successfully restocked!`);
  };

  // Switcher Tab bar
  const renderTabBar = () => (
    <View style={[styles.tabBar, { borderBottomColor: theme.backgroundSelected }]}>
      {(['Queue', 'Inventory & Sales'] as OpsTab[]).map((tab) => (
        <TouchableOpacity
          key={tab}
          style={[
            styles.tabButton,
            activeTab === tab && { borderBottomColor: theme.text, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab(tab)}
        >
          <Text
            style={[
              styles.tabButtonText,
              { color: activeTab === tab ? theme.text : theme.textSecondary },
              activeTab === tab && { fontWeight: 'bold' },
            ]}
          >
            {tab === 'Queue' ? `👩‍🍳 Orders Queue (${activeOrders.length})` : '📊 Inventory & Ledger'}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  // Status Action Buttons
  const renderStatusActions = (order: Order) => {
    switch (order.status) {
      case 'Pending Payment':
        return (
          <View style={styles.actionBtnRow}>
            <Text style={[styles.paymentAlertText, { color: '#C0392B' }]}>
              Awaiting Safaricom M-Pesa response...
            </Text>
          </View>
        );
      case 'Brewing':
        return (
          <View style={styles.actionBtnRow}>
            <TouchableOpacity
              style={[styles.statusActionBtn, { backgroundColor: '#3498DB' }]}
              onPress={() => updateOrderStatus(order.id, 'Ready')}
            >
              <Text style={styles.actionBtnText}>🔔 Mark Ready (Serve)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.statusActionBtn, { backgroundColor: '#7F8C8D' }]}
              onPress={() => updateOrderStatus(order.id, 'Cancelled')}
            >
              <Text style={styles.actionBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        );
      case 'Ready':
        return (
          <View style={styles.actionBtnRow}>
            <TouchableOpacity
              style={[styles.statusActionBtn, { backgroundColor: '#2ECC71' }]}
              onPress={() => updateOrderStatus(order.id, 'Served')}
            >
              <Text style={styles.actionBtnText}>✅ Mark Served</Text>
            </TouchableOpacity>
          </View>
        );
      default:
        return null;
    }
  };

  // Tab 1: Orders Queue View
  const renderOrdersQueue = () => (
    <ScrollView style={styles.tabScrollView} contentContainerStyle={styles.scrollContent}>
      <Text style={[styles.groupTitle, { color: theme.text }]}>Active Brewing Queue</Text>
      
      {activeOrders.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.backgroundElement }]}>
          <Text style={{ color: theme.textSecondary, fontStyle: 'italic' }}>
            No active orders. All cleared! ☕🎉
          </Text>
        </View>
      ) : (
        <View style={styles.ordersGrid}>
          {activeOrders.map((order) => {
            const statusColor = getStatusStyle(order.status);
            return (
              <View
                key={order.id}
                style={[styles.orderCard, { backgroundColor: theme.backgroundElement }]}
              >
                <View style={styles.orderCardHeader}>
                  <View>
                    <Text style={[styles.orderId, { color: theme.text }]}>{order.id}</Text>
                    <Text style={[styles.customerName, { color: theme.textSecondary }]}>
                      {order.customerName}
                    </Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: statusColor.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: statusColor.text }]}>
                      {order.status}
                    </Text>
                  </View>
                </View>

                {/* Items detail list */}
                <View style={[styles.orderItemsList, { borderBottomColor: theme.backgroundSelected }]}>
                  {order.items.map((item, idx) => (
                    <View key={idx} style={styles.orderItemDetailRow}>
                      <Text style={[styles.itemQtyName, { color: theme.text }]}>
                        {item.quantity}x {item.name}
                      </Text>
                      <Text style={[styles.itemPriceDetail, { color: theme.textSecondary }]}>
                        KSh {item.price * item.quantity}
                      </Text>
                      {item.customization ? (
                        <Text style={[styles.itemCustomizationDetail, { color: '#D35400' }]}>
                          ↳ Custom: {item.customization}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>

                {/* Footer and billing */}
                <View style={styles.orderCardFooter}>
                  <View>
                    <Text style={[styles.payMethodText, { color: theme.textSecondary }]}>
                      Pay Method: {order.paymentMethod === 'M-Pesa' ? '📲 M-Pesa' : '💵 Cash'}
                    </Text>
                    {order.mpesaCode ? (
                      <Text style={[styles.mpesaCodeText, { color: '#196F3D' }]}>
                        Receipt: {order.mpesaCode}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.orderTotalValue, { color: theme.text }]}>
                    KSh {order.total.toLocaleString()}
                  </Text>
                </View>

                {/* Barista control actions */}
                {renderStatusActions(order)}
              </View>
            );
          })}
        </View>
      )}

      {/* Completed Orders history */}
      <Text style={[styles.groupTitle, { color: theme.text, marginTop: Spacing.five }]}>
        Recently Completed Orders
      </Text>
      
      <ScrollView horizontal={true} showsHorizontalScrollIndicator={false}>
        <View style={styles.completedListRow}>
          {pastOrders.map((order) => {
            const statusColor = getStatusStyle(order.status);
            return (
              <View
                key={order.id}
                style={[
                  styles.completedMiniCard,
                  { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected },
                ]}
              >
                <View style={styles.orderCardHeader}>
                  <Text style={[styles.miniOrderId, { color: theme.text }]}>{order.id}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: statusColor.bg, paddingVertical: 1, paddingHorizontal: 4 }]}>
                    <Text style={{ color: statusColor.text, fontSize: 8, fontWeight: 'bold' }}>
                      {order.status}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.miniCustName, { color: theme.textSecondary }]} numberOfLines={1}>
                  {order.customerName}
                </Text>
                <Text style={[styles.miniTotal, { color: theme.text }]}>
                  KSh {order.total.toLocaleString()}
                </Text>
                <Text style={[styles.miniTime, { color: theme.textSecondary }]}>
                  {new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </ScrollView>
  );

  // Tab 2: Inventory & Ledger View
  const renderInventorySales = () => (
    <ScrollView style={styles.tabScrollView} contentContainerStyle={styles.scrollContent}>
      {/* Financial Metrics Cards */}
      <Text style={[styles.groupTitle, { color: theme.text }]}>Sales Report (Today)</Text>
      <View style={styles.metricsContainer}>
        <View style={[styles.metricCard, { backgroundColor: theme.backgroundElement }]}>
          <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Total Sales</Text>
          <Text style={[styles.metricValue, { color: theme.text }]}>
            KSh {totalRevenue.toLocaleString()}
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 10, marginTop: 4 }}>
            {servedOrders.length} Served Orders
          </Text>
        </View>

        <View style={[styles.metricCard, { backgroundColor: theme.backgroundElement }]}>
          <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>M-Pesa Ledger</Text>
          <Text style={[styles.metricValue, { color: '#4FAD47' }]}>
            KSh {mpesaRevenue.toLocaleString()}
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 10, marginTop: 4 }}>
            {servedOrders.filter(o => o.paymentMethod === 'M-Pesa').length} Transactions
          </Text>
        </View>

        <View style={[styles.metricCard, { backgroundColor: theme.backgroundElement }]}>
          <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>Cash & Card</Text>
          <Text style={[styles.metricValue, { color: theme.text }]}>
            KSh {(cashRevenue + cardRevenue).toLocaleString()}
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 10, marginTop: 4 }}>
            Cash: KSh {cashRevenue.toLocaleString()}
          </Text>
        </View>
      </View>

      {/* Inventory restock grids */}
      <Text style={[styles.groupTitle, { color: theme.text, marginTop: Spacing.five }]}>
        Kahawa Inventory Management
      </Text>

      <View style={styles.inventoryList}>
        {inventory.map((item) => {
          const isLow = item.quantity <= item.lowThreshold;
          return (
            <View
              key={item.id}
              style={[
                styles.inventoryCard,
                { backgroundColor: theme.backgroundElement },
                isLow && styles.lowStockBorder,
              ]}
            >
              <View style={styles.inventoryDetails}>
                <Text style={[styles.inventoryName, { color: theme.text }]}>{item.name}</Text>
                <View style={styles.inventoryQuantityRow}>
                  <Text
                    style={[
                      styles.inventoryQuantityText,
                      { color: isLow ? '#C0392B' : theme.text },
                    ]}
                  >
                    {item.quantity} {item.unit}
                  </Text>
                  {isLow && (
                    <View style={styles.lowStockBadge}>
                      <Text style={styles.lowStockBadgeText}>LOW STOCK</Text>
                    </View>
                  )}
                </View>
                <Text style={{ color: theme.textSecondary, fontSize: 11 }}>
                  Limit threshold: {item.lowThreshold} {item.unit}
                </Text>
              </View>

              {/* Restock Section */}
              <View style={styles.restockForm}>
                <TextInput
                  style={[
                    styles.restockInput,
                    {
                      backgroundColor: theme.background,
                      color: theme.text,
                      borderColor: theme.backgroundSelected,
                    },
                  ]}
                  placeholder={`+ Qty`}
                  placeholderTextColor={theme.textSecondary}
                  keyboardType="numeric"
                  value={restockAmounts[item.id] || ''}
                  onChangeText={(val) =>
                    setRestockAmounts((prev) => ({ ...prev, [item.id]: val }))
                  }
                />
                <TouchableOpacity
                  style={[styles.restockBtn, { backgroundColor: theme.text }]}
                  onPress={() => handleRestock(item.id)}
                >
                  <Text style={styles.restockBtnText}>Add</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>

      {/* Audit/Receipt Logs */}
      <Text style={[styles.groupTitle, { color: theme.text, marginTop: Spacing.five }]}>
        M-Pesa & Cash Transaction Ledger
      </Text>
      
      <View style={[styles.ledgerTable, { backgroundColor: theme.backgroundElement }]}>
        {servedOrders.length === 0 ? (
          <View style={styles.emptyTable}>
            <Text style={{ color: theme.textSecondary, fontStyle: 'italic' }}>
              No transactions recorded in the ledger yet.
            </Text>
          </View>
        ) : (
          servedOrders.map((o) => (
            <View
              key={o.id}
              style={[styles.ledgerTableRow, { borderBottomColor: theme.backgroundSelected }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.ledgerTextBold, { color: theme.text }]}>
                  {o.customerName}
                </Text>
                <Text style={{ color: theme.textSecondary, fontSize: 10 }}>
                  {new Date(o.createdAt).toLocaleTimeString()} | ID: {o.id}
                </Text>
              </View>
              <View style={{ flex: 1, alignItems: 'flex-start' }}>
                <Text style={[styles.ledgerTextBold, { color: o.paymentMethod === 'M-Pesa' ? '#4FAD47' : theme.text }]}>
                  {o.paymentMethod}
                </Text>
                {o.mpesaCode && (
                  <Text style={{ color: '#117A65', fontSize: 10, fontWeight: 'bold' }}>
                    {o.mpesaCode}
                  </Text>
                )}
              </View>
              <Text style={[styles.ledgerTextBold, { color: theme.text, minWidth: 80, textAlign: 'right' }]}>
                KSh {o.total.toLocaleString()}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      {renderTabBar()}
      <View style={styles.container}>
        {activeTab === 'Queue' ? renderOrdersQueue() : renderInventorySales()}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    paddingBottom: Platform.OS === 'ios' ? BottomTabInset : 0,
  },
  container: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabButton: {
    flex: 1,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  tabButtonText: {
    fontSize: 14,
  },
  tabScrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.six,
  },
  groupTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: Spacing.three,
  },
  emptyState: {
    padding: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ordersGrid: {
    gap: Spacing.four,
  },
  orderCard: {
    borderRadius: 12,
    padding: Spacing.four,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  orderCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.three,
  },
  orderId: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  customerName: {
    fontSize: 13,
    marginTop: 2,
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  orderItemsList: {
    borderBottomWidth: 1,
    paddingBottom: Spacing.three,
    marginBottom: Spacing.three,
    gap: 6,
  },
  orderItemDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  itemQtyName: {
    fontSize: 14,
    fontWeight: '600',
  },
  itemPriceDetail: {
    fontSize: 13,
  },
  itemCustomizationDetail: {
    fontSize: 12,
    width: '100%',
    marginTop: 2,
    fontStyle: 'italic',
  },
  orderCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  payMethodText: {
    fontSize: 12,
  },
  mpesaCodeText: {
    fontSize: 12,
    fontWeight: 'bold',
    marginTop: 2,
  },
  orderTotalValue: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  actionBtnRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.four,
  },
  paymentAlertText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  statusActionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  // Metrics section
  metricsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
    marginBottom: Spacing.four,
  },
  metricCard: {
    flex: 1,
    minWidth: 140,
    borderRadius: 8,
    padding: Spacing.three,
    elevation: 1,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  // Inventory Manager
  inventoryList: {
    gap: Spacing.two,
  },
  inventoryCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.three,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  lowStockBorder: {
    borderColor: '#C0392B',
  },
  inventoryDetails: {
    flex: 1.5,
  },
  inventoryName: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  inventoryQuantityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 4,
  },
  inventoryQuantityText: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  lowStockBadge: {
    backgroundColor: '#FDEDEC',
    borderColor: '#E74C3C',
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  lowStockBadgeText: {
    color: '#C0392B',
    fontSize: 8,
    fontWeight: 'bold',
  },
  restockForm: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  restockInput: {
    flex: 1,
    height: 36,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 8,
    fontSize: 12,
    textAlign: 'center',
  },
  restockBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 4,
    justifyContent: 'center',
  },
  restockBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  // Ledger section
  ledgerTable: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  emptyTable: {
    padding: 30,
    alignItems: 'center',
  },
  ledgerTableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.four,
    borderBottomWidth: 1,
  },
  ledgerTextBold: {
    fontSize: 13,
    fontWeight: '600',
  },
  // Mini cards
  completedListRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  completedMiniCard: {
    width: 140,
    borderRadius: 8,
    padding: Spacing.two,
    borderWidth: 1,
    justifyContent: 'space-between',
  },
  miniOrderId: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  miniCustName: {
    fontSize: 11,
    marginVertical: 4,
  },
  miniTotal: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  miniTime: {
    fontSize: 9,
    textAlign: 'right',
  },
});
