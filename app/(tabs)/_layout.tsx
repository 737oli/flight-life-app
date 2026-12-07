import Colors from '@/constants/Colors';
import { Tabs } from 'expo-router';
import { CalendarDays, CheckSquare, Home, Settings } from "lucide-react-native";
import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { refreshRoster } from '@/services/sharedRosterSync';

export default function TabLayout() {
  useEffect(() => {
    const checkRoster = () => { void refreshRoster().catch(() => undefined); };
    checkRoster();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        checkRoster();
      }
    });
    return () => subscription.remove();
  }, []);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors.light.tint,
        headerShown: false,
        tabBarStyle: {
          paddingBottom: 8,
          paddingTop: 8,
          height: 88,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color }) => <Home color={color} size={24} />,
        }}
      />
      <Tabs.Screen
        name="decisions"
        options={{
          title: "Decisions",
          tabBarIcon: ({ color }) => <CheckSquare color={color} size={24} />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: "Calendar",
          tabBarIcon: ({ color }) => <CalendarDays color={color} size={24} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color }) => <Settings color={color} size={24} />,
        }}
      />
    </Tabs>
  );
}
