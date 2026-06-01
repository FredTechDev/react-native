import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useKahawa } from '@/store/kahawaStore';

export function MpesaModal() {
  const { mpesaSimulation } = useKahawa();
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);

  if (!mpesaSimulation.active) return null;

  const handleSend = async () => {
    if (pin.length < 4) {
      alert('Please enter a 4-digit M-Pesa PIN');
      return;
    }
    setLoading(true);
    const success = await mpesaSimulation.confirm(pin);
    setLoading(false);
    if (success) {
      setPin('');
    }
  };

  const handleCancel = () => {
    mpesaSimulation.cancel();
    setPin('');
  };

  return (
    <Modal
      transparent={true}
      visible={mpesaSimulation.active}
      animationType="fade"
      onRequestClose={handleCancel}
    >
      <View style={styles.overlay}>
        <View style={styles.dialogContainer}>
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#4FAD47" />
              <Text style={styles.loadingText}>Sending STK Push to phone...</Text>
              <Text style={styles.subLoadingText}>Awaiting Safaricom response</Text>
            </View>
          ) : (
            <View style={styles.stkPush}>
              {/* Green Safaricom Header */}
              <View style={styles.header}>
                <Text style={styles.headerText}>Lipa na M-PESA</Text>
              </View>

              <View style={styles.content}>
                <Text style={styles.merchantText}>Kahawa Connect</Text>
                <Text style={styles.amountText}>
                  Pay KSh {mpesaSimulation.totalAmount.toLocaleString()}
                </Text>
                
                <Text style={styles.promptText}>Enter 4-digit PIN:</Text>
                
                <TextInput
                  style={styles.pinInput}
                  keyboardType="numeric"
                  secureTextEntry={true}
                  maxLength={4}
                  value={pin}
                  onChangeText={(val) => setPin(val.replace(/[^0-9]/g, ''))}
                  placeholder="xxxx"
                  placeholderTextColor="#888"
                  autoFocus={true}
                />
              </View>

              <View style={styles.buttonRow}>
                <TouchableOpacity style={styles.button} onPress={handleCancel}>
                  <Text style={styles.cancelBtnText}>CANCEL</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.button, styles.borderLeft]} onPress={handleSend}>
                  <Text style={styles.sendBtnText}>SEND</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialogContainer: {
    width: Platform.OS === 'web' ? 360 : '90%',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#EAEAEA',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  stkPush: {
    backgroundColor: '#F5F5F5',
  },
  header: {
    backgroundColor: '#4FAD47', // Safaricom Green
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  headerText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
    letterSpacing: 0.5,
  },
  content: {
    padding: 24,
    alignItems: 'center',
  },
  merchantText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333333',
    marginBottom: 4,
  },
  amountText: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#4FAD47',
    marginBottom: 20,
  },
  promptText: {
    fontSize: 14,
    color: '#555555',
    marginBottom: 8,
  },
  pinInput: {
    width: 140,
    height: 45,
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#CCCCCC',
    textAlign: 'center',
    fontSize: 20,
    fontWeight: 'bold',
    letterSpacing: 8,
    color: '#333333',
  },
  buttonRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderColor: '#CCCCCC',
    backgroundColor: '#EAEAEA',
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  borderLeft: {
    borderLeftWidth: 1,
    borderColor: '#CCCCCC',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#CC3333',
  },
  sendBtnText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#4FAD47',
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  loadingText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 15,
  },
  subLoadingText: {
    fontSize: 12,
    color: '#777',
    marginTop: 5,
  },
});
