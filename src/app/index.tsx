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
import { useKahawa, MenuItem, PaymentMethod } from '@/store/kahawaStore';
import { useTheme } from '@/hooks/use-theme';
import { BottomTabInset, Spacing } from '@/constants/theme';

export default function POSScreen() {
  const {
    menu,
    inventory,
    currentCart,
    addToCart,
    updateCartQuantity,
    clearCart,
    placeOrder,
  } = useKahawa();
  
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isLargeScreen = width > 768;

  // Local State
  const [selectedCategory, setSelectedCategory] = useState<'All' | 'Coffee' | 'Tea & Dawa' | 'Snacks'>('All');
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('M-Pesa');
  
  // Cash Calculations
  const [cashPaid, setCashPaid] = useState('');
  const [cartCustomizations, setCartCustomizations] = useState<{ [key: string]: string }>({});

  // Filtered menu
  const filteredMenu = menu.filter(
    (item) => selectedCategory === 'All' || item.category === selectedCategory
  );

  // Cart Info
  const cartItemKeys = Object.keys(currentCart);
  const cartTotal = cartItemKeys.reduce((sum, key) => {
    const item = menu.find((m) => m.id === key)!;
    return sum + item.price * currentCart[key].quantity;
  }, 0);

  // Low stock warning alerts
  const lowStockItems = inventory.filter((item) => item.quantity <= item.lowThreshold);

  // Calculate change for cash
  const parsedCashPaid = parseFloat(cashPaid) || 0;
  const changeDue = parsedCashPaid > cartTotal ? parsedCashPaid - cartTotal : 0;

  // Render low stock warning
  const renderStockWarning = () => {
    if (lowStockItems.length === 0) return null;
    return (
      <View style={[styles.stockAlertBar, { backgroundColor: '#FDF2E9', borderColor: '#E67E22' }]}>
        <Text style={[styles.stockAlertText, { color: '#D35400' }]}>
          ⚠️ Low Stock Alert: {lowStockItems.map((i) => `${i.name} (${i.quantity}${i.unit})`).join(', ')}
        </Text>
      </View>
    );
  };

  // Check ingredient availability
  const isItemAvailable = (menuItem: MenuItem): boolean => {
    for (const ingredient of menuItem.ingredients) {
      const invItem = inventory.find((i) => i.id === ingredient.inventoryId);
      if (!invItem || invItem.quantity < ingredient.amount) {
        return false;
      }
    }
    return true;
  };

  // Get ingredient stock summary
  const getStockSummary = (menuItem: MenuItem): string => {
    const limits = menuItem.ingredients.map((ing) => {
      const invItem = inventory.find((i) => i.id === ing.inventoryId);
      if (!invItem) return 0;
      return Math.floor(invItem.quantity / ing.amount);
    });
    const maxQty = Math.min(...limits);
    return maxQty > 0 ? `${maxQty} left` : 'Out of stock';
  };

  const handleCheckout = async () => {
    if (cartItemKeys.length === 0) {
      alert('Your cart is empty.');
      return;
    }

    if (paymentMethod === 'Cash' && parsedCashPaid < cartTotal) {
      alert(`Customer paid KSh ${parsedCashPaid}, but total is KSh ${cartTotal}.`);
      return;
    }

    try {
      await placeOrder(customerName, paymentMethod, paymentMethod === 'Cash' ? parsedCashPaid : undefined);
      // Reset local inputs
      setCustomerName('');
      setCashPaid('');
      setCartCustomizations({});
      alert(paymentMethod === 'M-Pesa' 
        ? 'STK Push sent to customer phone!' 
        : 'Order processed successfully!'
      );
    } catch (e: any) {
      alert(e.message || 'Error checking out.');
    }
  };

  // Category Selector Component
  const categories: ('All' | 'Coffee' | 'Tea & Dawa' | 'Snacks')[] = ['All', 'Coffee', 'Tea & Dawa', 'Snacks'];

  const renderCategoryTabs = () => (
    <View style={styles.categoryContainer}>
      {categories.map((cat) => (
        <TouchableOpacity
          key={cat}
          style={[
            styles.categoryTab,
            selectedCategory === cat
              ? { backgroundColor: theme.backgroundSelected }
              : { backgroundColor: theme.backgroundElement },
          ]}
          onPress={() => setSelectedCategory(cat)}
        >
          <Text
            style={[
              styles.categoryTabText,
              { color: theme.text },
              selectedCategory === cat && { fontWeight: 'bold' },
            ]}
          >
            {cat}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  // Left Section: Menu Grid
  const renderMenuSection = () => (
    <ScrollView style={styles.menuScrollView} contentContainerStyle={styles.menuContent}>
      <Text style={[styles.sectionTitle, { color: theme.text }]}>Kahawa Menu</Text>
      {renderCategoryTabs()}
      
      <View style={styles.menuGrid}>
        {filteredMenu.map((item) => {
          const available = isItemAvailable(item);
          const stockInfo = getStockSummary(item);
          const isLow = available && stockInfo !== 'Out of stock' && parseInt(stockInfo) <= 5;

          return (
            <TouchableOpacity
              key={item.id}
              disabled={!available}
              style={[
                styles.menuCard,
                { backgroundColor: theme.backgroundElement },
                !available && styles.disabledCard,
              ]}
              onPress={() => {
                addToCart(item.id, cartCustomizations[item.id] || '');
              }}
            >
              <View style={styles.menuCardHeader}>
                <Text style={styles.menuCardEmoji}>{item.image}</Text>
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: !available
                        ? '#FADBD8'
                        : isLow
                        ? '#FDEBD0'
                        : '#D4EFDF',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      {
                        color: !available
                          ? '#900C3F'
                          : isLow
                          ? '#D35400'
                          : '#196F3D',
                      },
                    ]}
                  >
                    {stockInfo}
                  </Text>
                </View>
              </View>

              <Text style={[styles.menuCardName, { color: theme.text }]} numberOfLines={1}>
                {item.name}
              </Text>
              
              <Text style={[styles.menuCardDesc, { color: theme.textSecondary }]} numberOfLines={2}>
                {item.description}
              </Text>

              <View style={styles.menuCardFooter}>
                <Text style={[styles.menuCardPrice, { color: theme.text }]}>
                  KSh {item.price}
                </Text>
                {available && (
                  <View style={[styles.plusButton, { backgroundColor: theme.backgroundSelected }]}>
                    <Text style={{ color: theme.text, fontSize: 16, fontWeight: 'bold' }}>+</Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </ScrollView>
  );

  // Right Section: Cart and Checkout
  const renderCartSection = () => (
    <View style={[styles.cartPanel, { backgroundColor: theme.backgroundElement }]}>
      <View style={styles.cartHeader}>
        <Text style={[styles.cartTitle, { color: theme.text }]}>Current Order</Text>
        {cartItemKeys.length > 0 && (
          <TouchableOpacity onPress={clearCart}>
            <Text style={{ color: '#CC3333', fontSize: 14, fontWeight: '600' }}>Clear All</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={styles.cartItemsScroll}>
        {cartItemKeys.length === 0 ? (
          <View style={styles.emptyCart}>
            <Text style={[styles.emptyCartText, { color: theme.textSecondary }]}>
              Empty Order. Tap menu items to add.
            </Text>
          </View>
        ) : (
          cartItemKeys.map((key) => {
            const menuItem = menu.find((m) => m.id === key)!;
            const cartItem = currentCart[key];

            return (
              <View
                key={key}
                style={[
                  styles.cartItemRow,
                  { borderBottomColor: theme.backgroundSelected },
                ]}
              >
                <View style={styles.cartItemLeft}>
                  <Text style={[styles.cartItemName, { color: theme.text }]}>
                    {menuItem.name}
                  </Text>
                  <Text style={[styles.cartItemPrice, { color: theme.textSecondary }]}>
                    KSh {menuItem.price} x {cartItem.quantity} = KSh {menuItem.price * cartItem.quantity}
                  </Text>
                  
                  {/* Customizations Input */}
                  <TextInput
                    style={[
                      styles.customizationInput,
                      {
                        backgroundColor: theme.background,
                        color: theme.text,
                        borderColor: theme.backgroundSelected,
                      },
                    ]}
                    placeholder="Customization (e.g. no sugar, hot)"
                    placeholderTextColor={theme.textSecondary}
                    value={cartCustomizations[key] || ''}
                    onChangeText={(text) => {
                      setCartCustomizations((prev) => ({ ...prev, [key]: text }));
                      // update cart custom
                      updateCartQuantity(key, cartItem.quantity); // trigger state sync
                    }}
                  />
                </View>

                <View style={styles.cartItemRight}>
                  <TouchableOpacity
                    style={[styles.qtyBtn, { backgroundColor: theme.backgroundSelected }]}
                    onPress={() => updateCartQuantity(key, cartItem.quantity - 1)}
                  >
                    <Text style={{ color: theme.text, fontWeight: 'bold' }}>-</Text>
                  </TouchableOpacity>
                  <Text style={[styles.qtyText, { color: theme.text }]}>{cartItem.quantity}</Text>
                  <TouchableOpacity
                    style={[styles.qtyBtn, { backgroundColor: theme.backgroundSelected }]}
                    onPress={() => updateCartQuantity(key, cartItem.quantity + 1)}
                  >
                    <Text style={{ color: theme.text, fontWeight: 'bold' }}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Customer Info & Payments */}
      <View style={[styles.checkoutSection, { borderTopColor: theme.backgroundSelected }]}>
        <Text style={[styles.checkoutTitle, { color: theme.text }]}>Customer Details</Text>
        
        <TextInput
          style={[
            styles.detailsInput,
            {
              backgroundColor: theme.background,
              color: theme.text,
              borderColor: theme.backgroundSelected,
            },
          ]}
          placeholder="Customer Name (e.g. John Doe)"
          placeholderTextColor={theme.textSecondary}
          value={customerName}
          onChangeText={setCustomerName}
        />

        {/* Payment Methods */}
        <Text style={[styles.checkoutSubTitle, { color: theme.text }]}>Payment Method</Text>
        <View style={styles.paymentMethodsRow}>
          {(['M-Pesa', 'Cash', 'Card'] as PaymentMethod[]).map((method) => (
            <TouchableOpacity
              key={method}
              style={[
                styles.paymentMethodBtn,
                paymentMethod === method
                  ? { backgroundColor: method === 'M-Pesa' ? '#4FAD47' : theme.backgroundSelected }
                  : { backgroundColor: theme.background },
                { borderColor: theme.backgroundSelected },
              ]}
              onPress={() => setPaymentMethod(method)}
            >
              <Text
                style={[
                  styles.paymentMethodBtnText,
                  { color: paymentMethod === method ? (method === 'M-Pesa' ? '#FFF' : theme.text) : theme.textSecondary },
                  paymentMethod === method && { fontWeight: 'bold' },
                ]}
              >
                {method === 'M-Pesa' ? '📲 M-Pesa' : method === 'Cash' ? '💵 Cash' : '💳 Card'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Localized Cash calculations */}
        {paymentMethod === 'Cash' && (
          <View style={styles.cashCalculationPanel}>
            <TextInput
              style={[
                styles.detailsInput,
                {
                  backgroundColor: theme.background,
                  color: theme.text,
                  borderColor: theme.backgroundSelected,
                },
              ]}
              keyboardType="numeric"
              placeholder="Amount Paid (KSh)"
              placeholderTextColor={theme.textSecondary}
              value={cashPaid}
              onChangeText={setCashPaid}
            />

            {/* Quick Denomination buttons */}
            <View style={styles.denominationsRow}>
              {[50, 100, 200, 500, 1000].map((denom) => (
                <TouchableOpacity
                  key={denom}
                  style={[styles.denomBtn, { backgroundColor: theme.background }]}
                  onPress={() => {
                    const current = parseFloat(cashPaid) || 0;
                    setCashPaid((current + denom).toString());
                  }}
                >
                  <Text style={{ color: theme.text, fontSize: 11, fontWeight: 'bold' }}>
                    +{denom}
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={[styles.denomBtn, { backgroundColor: '#FADBD8' }]}
                onPress={() => setCashPaid('')}
              >
                <Text style={{ color: '#C0392B', fontSize: 11, fontWeight: 'bold' }}>Clear</Text>
              </TouchableOpacity>
            </View>

            {parsedCashPaid > 0 && (
              <View style={styles.changeDueRow}>
                <Text style={{ color: theme.textSecondary }}>Change Due:</Text>
                <Text style={{ color: changeDue >= 0 ? '#196F3D' : '#900C3F', fontSize: 16, fontWeight: 'bold' }}>
                  KSh {changeDue.toLocaleString()}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Total & Checkout */}
        <View style={styles.totalRow}>
          <Text style={[styles.totalLabel, { color: theme.textSecondary }]}>Total Amount</Text>
          <Text style={[styles.totalPrice, { color: theme.text }]}>
            KSh {cartTotal.toLocaleString()}
          </Text>
        </View>

        <TouchableOpacity
          style={[
            styles.checkoutBtn,
            {
              backgroundColor:
                paymentMethod === 'M-Pesa'
                  ? '#4FAD47'
                  : cartTotal === 0
                  ? theme.backgroundSelected
                  : theme.text,
            },
          ]}
          disabled={cartTotal === 0}
          onPress={handleCheckout}
        >
          <Text style={styles.checkoutBtnText}>
            {paymentMethod === 'M-Pesa'
              ? 'Trigger M-Pesa STK Push'
              : `Complete Order (KSh ${cartTotal.toLocaleString()})`}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      {renderStockWarning()}
      <View style={[styles.container, isLargeScreen ? styles.rowLayout : styles.columnLayout]}>
        {renderMenuSection()}
        {renderCartSection()}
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
  rowLayout: {
    flexDirection: 'row',
  },
  columnLayout: {
    flexDirection: 'column',
  },
  stockAlertBar: {
    paddingVertical: 10,
    paddingHorizontal: Spacing.four,
    borderWidth: 1,
    borderRadius: 8,
    marginHorizontal: Spacing.four,
    marginTop: Spacing.two,
  },
  stockAlertText: {
    fontSize: 12,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  menuScrollView: {
    flex: 2,
    paddingHorizontal: Spacing.four,
  },
  menuContent: {
    paddingBottom: BottomTabInset + Spacing.five,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginVertical: Spacing.three,
  },
  categoryContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginBottom: Spacing.four,
  },
  categoryTab: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.four,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  categoryTabText: {
    fontSize: 13,
  },
  menuGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  menuCard: {
    flexGrow: 1,
    width: '45%',
    minWidth: 160,
    borderRadius: 12,
    padding: Spacing.three,
    justifyContent: 'space-between',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  disabledCard: {
    opacity: 0.5,
  },
  menuCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.two,
  },
  menuCardEmoji: {
    fontSize: 28,
  },
  badge: {
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  menuCardName: {
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  menuCardDesc: {
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 10,
  },
  menuCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  menuCardPrice: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  plusButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Cart styles
  cartPanel: {
    flex: 1,
    minWidth: 320,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: -2, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.three,
  },
  cartTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  cartItemsScroll: {
    flex: 1,
    maxHeight: Platform.OS === 'web' ? '40%' : 250,
  },
  emptyCart: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyCartText: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  cartItemRow: {
    paddingVertical: Spacing.two,
    borderBottomWidth: 1,
  },
  cartItemLeft: {
    flex: 1,
  },
  cartItemName: {
    fontSize: 14,
    fontWeight: '600',
  },
  cartItemPrice: {
    fontSize: 12,
    marginTop: 2,
  },
  customizationInput: {
    height: 32,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 8,
    fontSize: 11,
    marginTop: 6,
  },
  cartItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 12,
  },
  qtyBtn: {
    width: 24,
    height: 24,
    borderRadius: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  qtyText: {
    fontSize: 14,
    fontWeight: 'bold',
    minWidth: 16,
    textAlign: 'center',
  },
  // Checkout sections
  checkoutSection: {
    borderTopWidth: 1,
    paddingTop: Spacing.three,
    marginTop: Spacing.two,
  },
  checkoutTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: Spacing.two,
  },
  detailsInput: {
    height: 40,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: Spacing.three,
    fontSize: 13,
    marginBottom: Spacing.three,
  },
  checkoutSubTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    marginBottom: Spacing.two,
  },
  paymentMethodsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  paymentMethodBtn: {
    flex: 1,
    paddingVertical: Spacing.two,
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1,
  },
  paymentMethodBtnText: {
    fontSize: 11,
  },
  cashCalculationPanel: {
    marginBottom: Spacing.three,
  },
  denominationsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: Spacing.two,
  },
  denomBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#DDD',
  },
  changeDueRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.one,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: Spacing.two,
  },
  totalLabel: {
    fontSize: 14,
  },
  totalPrice: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  checkoutBtn: {
    paddingVertical: Spacing.three,
    borderRadius: 8,
    alignItems: 'center',
  },
  checkoutBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
});
