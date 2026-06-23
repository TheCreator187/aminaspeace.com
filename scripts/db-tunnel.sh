#!/usr/bin/env bash
exec ssh -N -L 5433:127.0.0.1:5433 btech-server@137.184.138.192
